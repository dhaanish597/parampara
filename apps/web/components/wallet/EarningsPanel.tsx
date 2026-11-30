"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { EarningsData } from "@/lib/api/endpoints";
import { useT } from "@/lib/i18n/I18nProvider";

import { Badge } from "../ui/Badge";
import { Card, CardTitle } from "../ui/Card";
import { Icon } from "../ui/Icon";

function PayoutChart({ events }: { events: EarningsData["royalty_events"] }) {
  const data = events.map((ev, i) => ({ name: `#${i + 1}`, rupees: ev.amount_paise / 100 }));
  return (
    <div className="h-52" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e7dfd0" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "#fff1cf" }} formatter={(v) => `₹${Number(v).toFixed(2)}`} />
          <Bar dataKey="rupees" fill="#f0a30a" radius={[8, 8, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function EarningsPanel({ earnings }: { earnings: EarningsData }) {
  const { t } = useT();
  const rupees = (earnings.total_paise / 100).toFixed(2);
  const events = earnings.royalty_events;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[0.9fr_1.1fr]">
      <Card tone="ink" className="bg-lattice-light flex flex-col gap-3 !p-7">
        <Badge tone="saffron" icon="alert" size="md">{t("wallet.testBadge")}</Badge>
        <p className="text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">{t("wallet.earningsTotal", { rupees })}</p>
        <p className="text-white/80">{t("wallet.testModeNote")}</p>
      </Card>
      <Card>
        <CardTitle icon="rupee">{t("wallet.payoutHistory")}</CardTitle>
        {events.length === 0 ? (
          <p className="text-ink-soft">{t("wallet.noEarnings")}</p>
        ) : (
          <div className="flex flex-col gap-4">
            <PayoutChart events={events} />
            <ul className="flex flex-col gap-2">
              {events.map((ev) => (
                <li key={ev.id} className="flex items-center gap-3 rounded-xl border border-line bg-bg p-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-saffron-soft text-saffron-strong">
                    <Icon name="rupee" size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{ev.role}</p>
                    <p className="font-mono text-xs text-ink-soft">{ev.licence_id.slice(0, 12)}</p>
                  </div>
                  <span className="font-bold tabular-nums">₹{(ev.amount_paise / 100).toFixed(2)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
