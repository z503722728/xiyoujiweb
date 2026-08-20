/**
 * EP-07-06：通用按钮（美术圣经 §7.1 按钮系统）
 *
 * 主按钮（翡翠绿）/ 危险按钮（朱砂）/ 次要按钮（暗金描边）
 * 文字规格统一 Bold 16px（可访问性大文字标准 ≥3:1）。
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'danger' | 'secondary'

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  variant?: ButtonVariant
  children: ReactNode
  className?: string
}

export function Button({
  variant = 'primary',
  children,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
