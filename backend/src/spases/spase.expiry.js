
import { endSpase, expireVisits, presenceLeaseMs } from "./spase.history.js";
import { db } from "../libs/db.js";

export const emptySpaseTimeoutMs = 5 * 60 * 1000;

export const emptySpaseDeadline = (spase) => spase.emptySince
    ? spase.emptySince.getTime() + emptySpaseTimeoutMs
    : null;

export const closeEmptySpase = (tx, spase) =>
    endSpase(tx, spase, "EMPTY_TIMEOUT", null, new Date(emptySpaseDeadline(spase)));

export function createSpaseExpiry(withSpase, hasConnections, database = db) {
    let running = false;
    let stopped = false;
    const timers = new Map();
    const tokens = new Map();

    const cancel = (spaseId) => {
        clearTimeout(timers.get(spaseId));
        timers.delete(spaseId);
        tokens.delete(spaseId);
    };

    const retry = (spaseId, token) => {
        if (stopped || tokens.get(spaseId) !== token) return;
        const timer = setTimeout(() => {
            timers.delete(spaseId);
            void scheduleSafely(spaseId);
        }, 30_000);
        timer.unref();
        timers.set(spaseId, timer);
    };

    const scheduleSafely = async (spaseId) => {
        if (stopped) return;
        cancel(spaseId);
        const token = {};
        tokens.set(spaseId, token);
        try {
            const [spase, visit] = await Promise.all([
                database.codingSpase.findUnique({ where: { id: spaseId }, select: { closedAt: true, emptySince: true } }),
                database.codingSpaseVisit.findFirst({
                    where: { spaseId, leftAt: null, disconnectedAt: { not: null } },
                    orderBy: { lastSeenAt: "asc" }, select: { lastSeenAt: true },
                }),
            ]);
            if (stopped || tokens.get(spaseId) !== token) return;
            if (!spase || spase.closedAt) {
                tokens.delete(spaseId);
                return;
            }
            const deadline = Math.min(
                emptySpaseDeadline(spase) ?? Infinity,
                visit ? visit.lastSeenAt.getTime() + presenceLeaseMs : Infinity,
            );
            if (!Number.isFinite(deadline)) {
                tokens.delete(spaseId);
                return;
            }
            const timer = setTimeout(() => {
                if (stopped || tokens.get(spaseId) !== token) return;
                timers.delete(spaseId);
                void (async () => {
                    try {
                        await withSpase(spaseId, (tx) => expireVisits(tx, spaseId));
                    } catch (error) {
                        if (error.code !== "SPASE_UNAVAILABLE") {
                            console.error("Spase expiry failed", error);
                            retry(spaseId, token);
                            return;
                        }
                    }
                    if (tokens.get(spaseId) === token) await scheduleSafely(spaseId);
                })();
            }, Math.max(1, deadline - Date.now()));
            timer.unref();
            timers.set(spaseId, timer);
        } catch (error) {
            console.error("Could not schedule Spase expiry", error);
            retry(spaseId, token);
        }
    };

    const updatePresence = (tx, spase) => {
        if (hasConnections(spase.id)) {
            return tx.codingSpase.update({
                where: { id: spase.id },
                data: { emptySince: null, lastOccupiedAt: new Date() },
            });
        }
        if (!spase.emptySince) {
            return tx.codingSpase.update({
                where: { id: spase.id }, data: { emptySince: new Date() },
            });
        }
    };

    const sweep = async () => {
        if (running) return;
        running = true;
        try {
            const stale = await database.codingSpaseVisit.findMany({
                where: { leftAt: null, disconnectedAt: { not: null }, lastSeenAt: { lte: new Date(Date.now() - 60_000) } },
                select: { spaseId: true }, distinct: ["spaseId"], take: 100,
            });
            for (const { spaseId } of stale) {
                try { await withSpase(spaseId, (tx) => expireVisits(tx, spaseId)); }
                catch (error) { if (error.code !== "SPASE_UNAVAILABLE") throw error; }
            }
            const due = await database.codingSpase.findMany({
                where: { closedAt: null, emptySince: { lte: new Date(Date.now() - emptySpaseTimeoutMs) } },
                select: { id: true },
                take: 100,
            });
            for (const { id } of due) {
                try {
                    await withSpase(id, updatePresence);
                } catch (error) {
                    if (error.code !== "SPASE_UNAVAILABLE") throw error;
                }
            }
        } finally {
            running = false;
        }
    };

    const start = async () => {
        // Connections disappear on restart. Preserve existing empty deadlines and
        // recover interrupted sessions from the last persisted presence update.
        await database.$executeRaw`
            UPDATE "CodingSpase"
            SET "emptySince" = COALESCE("lastOccupiedAt", "createdAt")
            WHERE "closedAt" IS NULL AND "emptySince" IS NULL
        `;
        await database.codingSpaseVisit.updateMany({ where: { leftAt: null }, data: { disconnectedAt: new Date() } });
        await sweep();
        const open = await database.codingSpase.findMany({ where: { closedAt: null }, select: { id: true } });
        await Promise.all(open.map(({ id }) => scheduleSafely(id)));
        return () => {
            stopped = true;
            for (const timer of timers.values()) clearTimeout(timer);
            timers.clear();
            tokens.clear();
        };
    };

    return { updatePresence, scheduleSafely, cancel, start };
}
