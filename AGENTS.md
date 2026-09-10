# Aerospace ERP — Frontend Agent Rules

## CRITICAL THEME RULES

- CSS variables `--navy`, `--gold` do NOT exist. Use hardcoded hex via inline `style={{}}`.
- Utility classes `bg-surface-elevated`, `bg-surface-hover`, `bg-gold`, `text-gold` do NOT exist.
- Use `bg-surface-muted`, `bg-sidebar-hover/50`, `bg-primary`, `text-primary` instead.
- Available theme-aware CSS classes: `bg-success/10`, `bg-success/15`, `bg-success/20`, `bg-error/10`, `bg-error/15`, `bg-warning/10`, `bg-warning/15`, `bg-warning/20`, `text-success`, `text-error`, `text-warning`
- Button variants: `'primary' | 'secondary' | 'danger' | 'ghost'` only

## Toast Utility

```ts
import { toast } from '@/components/ui/Toast'
toast.success(msg)
toast.error(msg)
toast.warning(msg)
toast.info(msg)
```

## Error Handling Pattern (ALL pages)

```ts
async function handleSave() {
  try {
    await someStoreAction()
    toast.success('Saved')
    setShowForm(false)
  } catch (err: any) {
    toast.error(err?.response?.data?.message || err?.message || 'Failed to save')
  }
}
```

- `handleSave` must be `async`
- Store calls must be `await`ed inside `try/catch`
- `setShowForm(false)` ONLY on success
- `catch (err: any)` for TypeScript

## Backend Sync

All backend services use `sequelize.sync({ alter: true })`. When adding new model fields, just restart backend services. No manual DB changes needed.

## Sidebar Module Order (user-enforced)

1. Sales
2. Engineering
3. Material Management
4. Production
5. Maintenance
6. Quality
7. Training

## Engineering Sub-items Order (user-enforced)

1. Product Detail
2. Process Detail
3. Raw Material Details
4. BOM
5. ECN
6. ECN Review
7. Process & Machine Mapping
