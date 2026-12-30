import { ConnectionManager } from './lib/host/connections.js'
import { registerRoutes } from './lib/host/routes.js'
import { SessionStore } from './lib/host/sessions.js'

export const name = 'ssh-sessions'
export const inject = ['webServer']

/**
 * Host 半边：保存会话、SSH 连接与 SFTP 路由；界面由 client.js 渲染。
 */
export function apply(ctx) {
  const sessions = new SessionStore(ctx)
  const connections = new ConnectionManager()

  ctx.effect(() => {
    const disposers = registerRoutes(ctx, { sessions, connections })
    return () => {
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {}
      }
      connections.disposeAll()
    }
  }, 'dsh-ssh-sessions: routes')
}
