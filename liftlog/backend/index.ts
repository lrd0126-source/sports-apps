import { router, json, db, requireAuth } from '@appdeploy/sdk';

export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],
  'GET /api/journal': [
    requireAuth(),
    async ctx => {
      const [row] = await db.get('journals', [ctx.user!.userId], {
        consistent: true,
      });
      return json(row || { revision: 0 });
    },
  ],
  'POST /api/journal': [
    requireAuth(),
    async ctx => {
      const { revision, payload } = (ctx.body || {}) as {
        revision: number;
        payload: string;
      };
      if (
        !Number.isSafeInteger(revision) ||
        revision < 0 ||
        typeof payload !== 'string' ||
        payload.length > 360000
      )
        return json({ saved: false, reason: 'size' });
      const [saved] = await db.tx.update('journals', [
        {
          id: ctx.user!.userId,
          record: { revision: revision + 1, payload },
          if: { revision: revision || undefined },
        },
      ]);
      return json({ saved, revision: revision + 1 });
    },
  ],
});
