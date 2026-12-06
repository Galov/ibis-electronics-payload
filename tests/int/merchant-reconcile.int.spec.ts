import { describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { merchantScanDay, reconcileMerchantPage } from '@/merchant/reconcile'

function fixture() {
  let run: any
  let queued: any[] = []
  let before: any
  const payload: any = {
    db: {
      beginTransaction: vi.fn(async () => {
        before = structuredClone({ run, queued })
        return 'transaction'
      }),
      commitTransaction: vi.fn(async () => {}),
      rollbackTransaction: vi.fn(async () => {
        run = before.run
        queued = before.queued
      }),
    },
    find: vi.fn(async ({ collection, where, req }) => {
      expect(req.transactionID).toBe('transaction')
      if (collection === 'merchant-daily-scans') return { docs: run ? [run] : [] }
      if (collection === 'products') return { docs: [{ id: 'existing' }, { id: 'new' }], hasNextPage: false }
      if (where?.productId) return { docs: [{ productId: 'existing' }] }
      return {
        docs: [
          { id: 'entry1', productId: 'existing' },
          { id: 'entry2', productId: 'deleted' },
          { id: 'entry3', productId: 'unpublished' },
        ],
        hasNextPage: false,
      }
    }),
    findByID: vi.fn(async () => structuredClone(run)),
    create: vi.fn(async ({ data }) => {
      run = { id: 'scan', ...data }
      return structuredClone(run)
    }),
    update: vi.fn(async ({ data }) => {
      run = { ...run, ...data }
      return structuredClone(run)
    }),
    jobs: { queue: vi.fn(async ({ req, ...args }) => {
      expect(req.transactionID).toBe('transaction')
      queued.push(args)
    }) },
  }
  return {
    payload,
    req: { payload } as PayloadRequest,
    jobs: () => queued,
    run: () => run,
  }
}

describe('Daily Merchant reconciliation', () => {
  it('uses the Bulgarian calendar date for scheduled starts', () => {
    expect(merchantScanDay(new Date('2026-12-06T23:30:00Z'))).toBe('2026-12-07')
  })

  it('checks known entries including deleted products and queues new public products once', async () => {
    const f = fixture()
    expect(await reconcileMerchantPage({}, {}, f.req)).toBe(3)
    const page = f.jobs().find(job => job.task === 'reconcileMerchantProducts').input
    expect(await reconcileMerchantPage(page, {}, f.req)).toBe(1)
    expect(f.jobs().filter(job => job.task === 'syncMerchantProduct').map(job => job.input.productId))
      .toEqual(['existing', 'deleted', 'unpublished', 'new'])
    expect(f.run()).toMatchObject({ phase: 'completed', queued: 4 })
    expect(await reconcileMerchantPage(page, {}, f.req)).toBe(0)
    expect(await reconcileMerchantPage({}, {}, f.req)).toBe(0)
    expect(f.jobs().filter(job => job.task === 'syncMerchantProduct')).toHaveLength(4)
  })

  it('rolls back queued products and the checkpoint together before a retry', async () => {
    const f = fixture()
    const original = f.payload.jobs.queue.getMockImplementation()
    f.payload.jobs.queue.mockImplementationOnce(async (args: any) => {
      await original(args)
      throw new Error('interrupted')
    })
    await expect(reconcileMerchantPage({}, {}, f.req)).rejects.toThrow('interrupted')
    expect(f.jobs()).toEqual([])
    expect(f.run()).toBeUndefined()
    expect(await reconcileMerchantPage({}, {}, f.req)).toBe(3)
    expect(f.jobs().filter(job => job.task === 'syncMerchantProduct')).toHaveLength(3)
  })
})
