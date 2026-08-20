/**
 * EP-07-09：客户端入口
 * 挂载 App（屏幕状态机 + ws-client 消息分发）
 */
import React from 'react'
import ReactDOM from 'react-dom/client'

import App from './App'
import { preloadAllCardImages } from './canvas/card-image-cache'
import './styles.css'

// 启动时预加载全部卡牌立绘（失败降级为程序化文字绘制）
void preloadAllCardImages()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
