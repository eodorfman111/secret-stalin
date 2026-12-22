# Secret Stalin

Multiplayer Secret Stalin for phones at the same table, with an optional shared Table Board for an iPad or TV.

Create a room, share the 4-letter code, and play. Hold to peek at your secret role. The host can add bots in the lobby.

Reformers try to enact five Reformer policies or execute Stalin. Stalinists try to enact six Stalinist policies, or elect Stalin as Premier after three Stalinist policies.

## License

Inspired by the classic social deduction ruleset, licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). This project is a retheme for phones: a server-authoritative rules engine, optional spectator board, reconnect, and lobby bots. It is released under the same license and is not for commercial use.

## Local development

```bash
npm install
npm run dev
```

The app uses Postgres when `DATABASE_URL` is set. Locally it stores rooms in `.pglite/`.

```bash
npm test
npm run build
```
