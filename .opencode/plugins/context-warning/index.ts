import { Plugin } from "@opencode/plugin"

const THRESHOLD = 100_000 // token threshold
const warned = new Set<string>() // warn once per session

export default Plugin.define({
  id: "context-warning",
  setup(ctx) {
    ctx.session.hook("context", (event) => {
      // rough token estimate: characters of all messages / 4
      const chars = JSON.stringify(event.messages).length
      const est = Math.round(chars / 4)

      if (est > THRESHOLD && !warned.has(event.sessionID)) {
        warned.add(event.sessionID)
        // 1) the model sees the warning and tells the user
        event.system.push({
          type: "text",
          text:
            `⚠️ CONTEXT WARNING: this session exceeds ~${est} tokens (>100k). ` +
            `Tell the user to run /compact or start a new session (skill: session-handoff). ` +
            `Do not start large new work in this session.`,
        })
        // 2) server log
        console.warn(`[context-warning] session ${event.sessionID}: ~${est} tokens`)
      }
      if (est <= THRESHOLD) warned.delete(event.sessionID) // reset after /compact
    })
  },
})