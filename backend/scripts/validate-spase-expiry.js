import assert from "node:assert/strict";
import { createSpaseExpiry, emptySpaseTimeoutMs } from "../src/spases/spase.expiry.js";
import { disconnectVisit, presenceLeaseMs } from "../src/spases/spase.history.js";

const waitUntil = async (condition, message) => {
    for (let attempt = 0; attempt < 60; attempt++) {
        if (condition()) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(message);
};

function createHarness(spases = [], visits = []) {
    const records = new Map(spases.map((spase) => [spase.id, spase]));
    let queries = 0;
    const database = {
        $executeRaw: async () => {
            queries++;
            for (const spase of records.values()) {
                if (!spase.closedAt && !spase.emptySince) spase.emptySince = spase.lastOccupiedAt ?? spase.createdAt;
            }
        },
        codingSpase: {
            findUnique: async ({ where }) => { queries++; return records.get(where.id) ?? null; },
            findMany: async ({ where }) => {
                queries++;
                return [...records.values()].filter((spase) => !spase.closedAt &&
                    (!where.emptySince || (spase.emptySince && spase.emptySince <= where.emptySince.lte)));
            },
            update: async ({ where, data }) => Object.assign(records.get(where.id), data),
        },
        codingSpaseVisit: {
            findFirst: async ({ where }) => {
                queries++;
                return visits.filter((visit) => visit.spaseId === where.spaseId && !visit.leftAt && visit.disconnectedAt)
                    .sort((a, b) => a.lastSeenAt - b.lastSeenAt)[0] ?? null;
            },
            findMany: async ({ where }) => {
                queries++;
                return visits.filter((visit) => !visit.leftAt && visit.disconnectedAt &&
                    (!where.spaseId || visit.spaseId === where.spaseId) &&
                    visit.lastSeenAt <= where.lastSeenAt.lte);
            },
            updateMany: async ({ data }) => {
                queries++;
                for (const visit of visits) if (!visit.leftAt) Object.assign(visit, data);
            },
            update: async ({ where, data }) => Object.assign(visits.find((visit) => visit.id === where.id), data),
        },
    };
    const unavailable = () => Object.assign(new Error("Spase ended"), { code: "SPASE_UNAVAILABLE" });
    const withSpase = async (id, action) => {
        const spase = records.get(id);
        if (!spase || spase.closedAt) throw unavailable();
        if (spase.emptySince && spase.emptySince.getTime() + emptySpaseTimeoutMs <= Date.now()) {
            spase.closedAt = new Date();
            spase.emptySince = null;
            throw unavailable();
        }
        return action(database, spase);
    };
    return { database, withSpase, queries: () => queries };
}

const empty = { id: "empty", createdAt: new Date(), emptySince: new Date(Date.now() - emptySpaseTimeoutMs + 80), closedAt: null };
const emptyHarness = createHarness([empty]);
const emptyExpiry = createSpaseExpiry(emptyHarness.withSpase, () => false, emptyHarness.database);
await emptyExpiry.scheduleSafely(empty.id);
await waitUntil(() => Boolean(empty.closedAt), "An empty Spase should close at its saved deadline.");

const reconnect = { id: "reconnect", createdAt: new Date(), emptySince: new Date(Date.now() - emptySpaseTimeoutMs + 150), closedAt: null };
const reconnectHarness = createHarness([reconnect]);
const reconnectExpiry = createSpaseExpiry(reconnectHarness.withSpase, () => true, reconnectHarness.database);
await reconnectExpiry.scheduleSafely(reconnect.id);
reconnect.emptySince = null;
await reconnectExpiry.scheduleSafely(reconnect.id);
await new Promise((resolve) => setTimeout(resolve, 180));
assert.equal(reconnect.closedAt, null, "A reconnect should cancel the empty-Spase deadline.");

const occupied = { id: "occupied", createdAt: new Date(), emptySince: null, closedAt: null };
const visit = { id: "visit", spaseId: occupied.id, lastSeenAt: new Date(Date.now() - presenceLeaseMs + 80),
    disconnectedAt: new Date(), leftAt: null };
const visitHarness = createHarness([occupied], [visit]);
const visitExpiry = createSpaseExpiry(visitHarness.withSpase, () => true, visitHarness.database);
await visitExpiry.scheduleSafely(occupied.id);
await waitUntil(() => Boolean(visit.leftAt), "A disconnected member should expire at the saved deadline.");
assert.equal(visit.leaveReason, "CONNECTION_LOST");

const resumed = { id: "resumed", spaseId: occupied.id, lastSeenAt: new Date(Date.now() - presenceLeaseMs + 150),
    disconnectedAt: new Date(), leftAt: null };
const resumedHarness = createHarness([occupied], [resumed]);
const resumedExpiry = createSpaseExpiry(resumedHarness.withSpase, () => true, resumedHarness.database);
await resumedExpiry.scheduleSafely(occupied.id);
resumed.disconnectedAt = null;
await resumedExpiry.scheduleSafely(occupied.id);
await new Promise((resolve) => setTimeout(resolve, 180));
assert.equal(resumed.leftAt, null, "Reconnecting should cancel the member's expiry deadline.");

let savedVisit, savedSeat;
await disconnectVisit({
    codingSpaseVisit: { updateMany: async ({ data }) => { savedVisit = data; } },
    codingSpaseMember: { updateMany: async ({ data }) => { savedSeat = data; } },
}, "spase", { userId: "member", sessionId: "session" });
assert.equal(savedVisit.lastSeenAt, savedVisit.disconnectedAt);
assert.equal(savedSeat.reservedUntil - savedVisit.disconnectedAt, presenceLeaseMs,
    "A disconnected member retains their seat for the full 60 seconds.");

const recovered = { id: "recovered", createdAt: new Date(), emptySince: new Date(Date.now() - emptySpaseTimeoutMs + 80), closedAt: null };
const recoveryHarness = createHarness([recovered]);
const recoveryExpiry = createSpaseExpiry(recoveryHarness.withSpase, () => false, recoveryHarness.database);
const stopRecovery = await recoveryExpiry.start();
await waitUntil(() => Boolean(recovered.closedAt), "Startup should restore a pending deadline.");
stopRecovery();

const idleHarness = createHarness();
const idleExpiry = createSpaseExpiry(idleHarness.withSpase, () => false, idleHarness.database);
const stopIdle = await idleExpiry.start();
const afterStartup = idleHarness.queries();
await new Promise((resolve) => setTimeout(resolve, 5_100));
assert.equal(idleHarness.queries(), afterStartup, "No database queries should run when no Spases need cleanup.");
stopIdle();

console.log("PASS: saved deadlines, reconnect cancellation, restart recovery, and no idle database polling.");
