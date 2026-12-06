import type { CollectionConfig } from 'payload'
import { adminOnly } from '@/access/adminOnly'

export const MerchantDailyScans: CollectionConfig = {
  slug: 'merchant-daily-scans',
  access: { read: adminOnly, create: () => false, update: () => false, delete: () => false },
  admin: { hidden: true },
  fields: [
    { name: 'day', type: 'text', required: true, unique: true },
    { name: 'phase', type: 'select', required: true, options: ['entries', 'products', 'completed'] },
    { name: 'cursor', type: 'text' },
    { name: 'queued', type: 'number', required: true, defaultValue: 0 },
    { name: 'completedAt', type: 'date' },
  ],
}
