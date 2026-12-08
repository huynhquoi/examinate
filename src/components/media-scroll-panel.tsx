import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function MediaScrollPanel({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      className={cn(
        'max-h-[calc(100dvh-8rem)] space-y-3 overflow-y-auto',
        className,
      )}
    />
  )
}

export function MediaImage({ className, alt = '', ...props }: ComponentProps<'img'>) {
  return <img {...props} alt={alt} className={cn('max-h-[50vh] w-full object-contain', className)} />
}
