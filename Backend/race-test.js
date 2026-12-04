// Fires 10 booking requests for the SAME slot at the same instant.
// Usage: TOKEN=$P DOC=$DOC SLOT=<startsAt> node race-test.js
const { TOKEN, DOC, SLOT } = process.env;

const book = () =>
  fetch("http://localhost:4000/patient/appointments", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ doctorId: DOC, startsAt: SLOT }),
  }).then(async (r) => ({ status: r.status, body: await r.json() }));

// Promise.all starts all 10 requests together, without waiting for any to finish
const results = await Promise.all(Array.from({ length: 10 }, book));

const count = {};
for (const r of results) count[r.status] = (count[r.status] ?? 0) + 1;
console.log("status counts:", count);
console.log("messages:", [...new Set(results.map((r) => r.body.error ?? "booked"))]);
