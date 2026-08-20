/**
 * EP-07-06：通用模态弹窗（美术圣经 §7.2 浮层/弹窗）
 * 半透明遮罩 rgba(0,0,0,0.6) + 居中卷轴式面板。
 */
import { useEffect } from 'react'

import { Button } from './Button'

import type { ReactNode } from 'react'


export interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  /** 底部操作区（默认渲染关闭按钮） */
  footer?: ReactNode
  /** 是否显示关闭按钮（默认 true） */
  closable?: boolean
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  closable = true,
}: ModalProps): React.JSX.Element {
  // ESC 关闭
  useEffect(() => {
    if (!closable) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, closable])

  return (
    <div className="modal-overlay" onClick={closable ? onClose : undefined}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2 className="modal-title">{title}</h2>
          {closable && (
            <button
              type="button"
              className="modal-close"
              aria-label="关闭"
              onClick={onClose}
            >
              ×
            </button>
          )}
        </header>
        <div className="modal-body">{children}</div>
        {footer !== undefined && <footer className="modal-footer">{footer}</footer>}
        {footer === undefined && (
          <footer className="modal-footer">
            <Button variant="secondary" onClick={onClose}>
              关闭
            </Button>
          </footer>
        )}
      </div>
    </div>
  )
}
