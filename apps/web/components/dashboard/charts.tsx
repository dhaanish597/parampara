"use client";

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { useT } from "@/lib/i18n/I18nProvider";
import type { MessageKey } from "@/lib/i18n/translate";

export const STATUS_ORDER = ["certified", "exam_ready", "learning", "not_started"] as const;
export type StatusKey = (typeof STATUS_ORDER)[number];

export const STATUS_COLOUR: Record<StatusKey, string> = {
  certified: "#15803d",
  exam_ready: "#3730a3",
  learning: "#f0a30a",
  not_started: "#cfc6b4",
};

export const STATUS_LABEL: Record<StatusKey, MessageKey> = {
  certified: "dashboard.status.certified",
  exam_ready: "dashboard.status.exam_ready",
  learning: "dashboard.status.learning",
  not_started: "dashboard.status.not_started",
};

export function toStatusKey(status: string): StatusKey {
  return (STATUS_ORDER as readonly string[]).includes(status) ? (status as StatusKey) : "not_started";
}

/** Learning-status mix for the whole centre. Counts only; never names or ranks a worker. */
export function StatusDonut({ counts }: { counts: Record<StatusKey, number> }) {
  const { t } = useT();
  const data = STATUS_ORDER.map((k) => ({ key: k, value: counts[k] })).filter((d) => d.value > 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="size-40 shrink-0" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={44} outerRadius={72} paddingAngle={3} stroke="none">
              {data.map((d) => <Cell key={d.key} fill={STATUS_COLOUR[d.key]} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {STATUS_ORDER.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-full" style={{ background: STATUS_COLOUR[k] }} />
            <span className="text-ink-soft">{t(STATUS_LABEL[k])}</span>
            <span className="ml-auto pl-4 font-bold tabular-nums">{counts[k]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Hours to competency, one anonymous bar per learner. */
export function HoursChart({ hours }: { hours: readonly number[] }) {
  const data = hours.map((h, i) => ({ name: `#${i + 1}`, hours: Number(Number(h).toFixed(1)) }));
  return (
    <div className="h-44" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#e7dfd0" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "#e9e8fb" }} />
          <Bar dataKey="hours" fill="#3730a3" radius={[8, 8, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
