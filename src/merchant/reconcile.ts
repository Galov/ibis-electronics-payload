import { catalogSourceLocale } from '@/i18n/catalogSource'
import type { Job, PayloadRequest } from 'payload'
import { publicProductWhere } from '@/access/publicProductWhere'

export type MerchantScanInput = {
  runId?: string
  cursor?: string
  phase?: 'products' | 'entries'
}

export function merchantScanDay(date: Date) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' }).format(date)
}

export async function reconcileMerchantPage(
  input: MerchantScanInput,
  job: Pick<Job, 'waitUntil'>,
  req: PayloadRequest,
) {
  const transactionID = await req.payload.db.beginTransaction()
  if (!transactionID) throw new Error('Merchant scanning requires transactions')
  const tx = { ...req, transactionID } as PayloadRequest
  try {
    let run
    if (input.runId) {
      run = await req.payload.findByID({
        collection: 'merchant-daily-scans', id: input.runId,
        depth: 0, overrideAccess: true, req: tx,
      })
      // A repeated page is already committed, including its queued product jobs.
      if (run.phase !== input.phase || (run.cursor || '') !== (input.cursor || '')) {
        await req.payload.db.commitTransaction(transactionID)
        return 0
      }
    } else {
      const day = merchantScanDay(job.waitUntil ? new Date(job.waitUntil) : new Date())
      const existing = await req.payload.find({
        collection: 'merchant-daily-scans', where: { day: { equals: day } },
        limit: 1, depth: 0, overrideAccess: true, req: tx,
      })
      if (existing.docs.length) {
        await req.payload.db.commitTransaction(transactionID)
        return 0
      }
      // The unique day index arbitrates simultaneous scheduled/manual starts.
      run = await req.payload.create({
        collection: 'merchant-daily-scans',
        data: { day, phase: 'entries', queued: 0 },
        overrideAccess: true, req: tx,
      })
    }

    const phase = run.phase
    if (phase === 'completed') {
      await req.payload.db.commitTransaction(transactionID)
      return 0
    }
    const result = await req.payload.find({
      collection: phase === 'entries' ? 'merchant-sync-entries' : 'products',
      ...(phase === 'products' ? catalogSourceLocale : {}),
      limit: 100, sort: 'id', depth: 0,
      where: {
        and: [
          ...(phase === 'products' ? [publicProductWhere] : []),
          ...(run.cursor ? [{ id: { greater_than: run.cursor } }] : []),
        ],
      },
      overrideAccess: true, req: tx,
    })
    let ids = result.docs.map(doc => 'productId' in doc ? doc.productId : doc.id)
    if (phase === 'products' && ids.length) {
      const known = await req.payload.find({
        collection: 'merchant-sync-entries',
        where: { productId: { in: ids } }, limit: ids.length,
        depth: 0, overrideAccess: true, req: tx,
      })
      const existingIds = new Set(known.docs.map(entry => entry.productId))
      ids = ids.filter(id => !existingIds.has(id))
    }
    // Entries are scanned first, including deleted/unpublished/out-of-stock products.
    // The product pass adds only products with no Merchant entry.
    for (const productId of ids) {
      await req.payload.jobs.queue({
        task: 'syncMerchantProduct', queue: 'merchant', input: { productId },
        meta: { merchantScanId: run.id }, req: tx,
      })
    }
    const nextPhase = result.hasNextPage ? phase : phase === 'entries' ? 'products' : 'completed'
    const cursor = result.hasNextPage ? result.docs.at(-1)!.id : null
    await req.payload.update({
      collection: 'merchant-daily-scans', id: run.id,
      data: {
        phase: nextPhase, cursor, queued: run.queued + ids.length,
        ...(nextPhase === 'completed' ? { completedAt: new Date().toISOString() } : {}),
      },
      overrideAccess: true, req: tx,
    })
    if (nextPhase !== 'completed') {
      await req.payload.jobs.queue({
        task: 'reconcileMerchantProducts', queue: 'merchant',
        input: { runId: run.id, phase: nextPhase, ...(cursor ? { cursor } : {}) },
        req: tx,
      })
    }
    await req.payload.db.commitTransaction(transactionID)
    return ids.length
  } catch (error) {
    await req.payload.db.rollbackTransaction(transactionID).catch(() => {})
    throw error
  }
}
