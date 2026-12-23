# Connecting AntBox People (`https://people.theantbox.com/`) to AntBox IMS

`https://people.theantbox.com/` is a Next.js App Router app on Vercel authenticated with Auth.js (`@theantbox.com` Google OAuth). Because browser routes redirect to `/login`, AntBox IMS connects via **authenticated service-to-service endpoints** (or signed webhooks) using a shared secret (`HRMS_API_KEY` / `HRMS_WEBHOOK_SECRET`).

## 1. Drop-In Next.js Route for `people.theantbox.com`

Add two small route handlers to the `people.theantbox.com` Next.js repository:

### A. `app/api/ims-sync/attendance/route.ts` (IMS pulls live attendance & leave balances)
```ts
import { NextResponse } from "next/server";
// import { db } from "@/lib/db"; // your Prisma / Drizzle / Postgres client

export async function GET(req: Request) {
  const key = req.headers.get("x-api-key") || req.headers.get("authorization")?.replace("Bearer ", "");
  if (!key || key !== process.env.IMS_BRIDGE_API_KEY) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Replace with your real AntBox People DB query:
  // const records = await db.attendance.findMany({ include: { user: true } });
  const records = [
    {
      email: "piyush.pandey@theantbox.com",
      empId: "ABX-L110",
      status: "in", // "in" | "out" | "leave"
      clockIn: "13:58",
      clockOut: "",
      shift: "2:00 – 10:00 PM",
      paidLeaveBalance: 8.5,
      sickLeaveBalance: 4.0
    }
  ];
  return NextResponse.json({ records });
}
```

### B. `app/api/ims-sync/clock/route.ts` (IMS pushes Start/End Day back to AntBox People)
```ts
import crypto from "node:crypto";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-antbox-signature") || "";
  const expected = crypto.createHmac("sha256", process.env.IMS_WEBHOOK_SECRET!).update(raw).digest("hex");
  if (sig !== expected) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  const body = JSON.parse(raw);
  // Upsert today's Start/End day event in AntBox People DB using body.email / body.empId
  return NextResponse.json({ ok: true, synced: body.email, status: body.status });
}
```

### C. Push real-time webhooks from `people.theantbox.com` → AntBox IMS
When a user clicks **Start my day** or **End my day** on `people.theantbox.com`, fire:
```ts
await fetch(`${process.env.ANTBOX_IMS_URL}/api/integrations/hrms/webhook`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-HRMS-Secret": process.env.IMS_WEBHOOK_SECRET!
  },
  body: JSON.stringify({
    email: user.email,
    status: action === "start" ? "in" : "out",
    timestamp: "13:58",
    shift: "2:00 – 10:00 PM",
    paidLeaveBalance: user.paidLeaveBalance,
    sickLeaveBalance: user.sickLeaveBalance
  })
});
```

## 2. Configure Credentials in AntBox IMS

Either set them in `.env`:
```env
HRMS_BASE_URL=https://people.theantbox.com
HRMS_API_KEY=your-shared-bridge-key
HRMS_WEBHOOK_SECRET=antbox-hrms-webhook-secret
```
Or configure them directly in the UI via **Attendance → AntBox People HRMS Connector** (or sidebar **HRMS & SQLite DB**) and click **Test Live Connection** and **Pull Live Data**.
