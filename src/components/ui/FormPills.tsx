import type { FormResult } from '../../types'
import { useTranslation } from 'react-i18next'
import { cn, formTone } from '../../lib/utils'

export function FormPills({
  form,
  size = 'sm',
  className,
}: {
  form: FormResult[]
  size?: 'xs' | 'sm'
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      {form.map((result, index) => (
        <span
          key={`${result}-${index}`}
          className={cn(
            'grid place-items-center rounded-[5px] font-display font-bold ring-1',
            size === 'xs' ? 'h-4 w-4 text-[8px]' : 'h-5 w-5 text-[9px]',
            formTone(result),
          )}
        >
          {t(({ W: 'standing.w', D: 'standing.d', L: 'standing.l' } as const)[result])}
        </span>
      ))}
    </span>
  )
}
