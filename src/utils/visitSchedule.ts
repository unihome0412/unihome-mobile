export type WeekdayCode = "Lun" | "Mar" | "Mié" | "Jue" | "Vie" | "Sáb" | "Dom";

export const VISIT_WEEKDAYS: WeekdayCode[] = [
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
  "Dom",
];

export const VISIT_MORNING_SLOTS = ["09:00", "10:00", "11:00"];
export const VISIT_AFTERNOON_SLOTS = [
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

export interface LandlordVisitSchedule {
  days: WeekdayCode[];
  slots: string[];
  slotsByDay?: Partial<Record<WeekdayCode, string[]>>;
}

export const DEFAULT_VISIT_DAYS: WeekdayCode[] = [
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
];
export const DEFAULT_VISIT_SLOTS: string[] = [
  "10:00",
  "11:00",
  "12:00",
  "16:00",
  "17:00",
];

export function buildSlotsByDayFromLegacy(
  days: WeekdayCode[],
  slots: string[]
): Record<WeekdayCode, string[]> {
  const map = {} as Record<WeekdayCode, string[]>;
  for (const d of VISIT_WEEKDAYS) {
    map[d] = days.includes(d) ? [...slots] : [];
  }
  return map;
}

export function getSlotsForWeekday(
  schedule: LandlordVisitSchedule | undefined,
  day: WeekdayCode
): string[] {
  if (!schedule) return [...DEFAULT_VISIT_SLOTS];
  if (schedule.slotsByDay && Array.isArray(schedule.slotsByDay[day])) {
    return schedule.slotsByDay[day]!;
  }
  return schedule.days.includes(day) ? schedule.slots : [];
}

export function formatVisitScheduleSummary(
  schedule: LandlordVisitSchedule
): string {
  const activeDays = schedule.days.filter(
    (d) => getSlotsForWeekday(schedule, d).length > 0
  );
  if (activeDays.length === 0) {
    return "Sin días activos · Configura tus horarios";
  }
  const firstSlots = [...getSlotsForWeekday(schedule, activeDays[0])].sort();
  const firstKey = firstSlots.join(",");
  const allEqual = activeDays.every(
    (d) => [...getSlotsForWeekday(schedule, d)].sort().join(",") === firstKey
  );
  const daysLabel =
    activeDays.length === 1 ? "1 día activo" : `${activeDays.length} días activos`;
  if (allEqual) {
    const slotsLabel =
      firstSlots.length === 1 ? "1 horario" : `${firstSlots.length} horarios`;
    return `${daysLabel} · ${slotsLabel} (9:00–19:00)`;
  }
  return `${daysLabel} · Horarios personalizados`;
}

export interface UpcomingVisitDateOption {
  label: string;
  weekday: WeekdayCode;
  fechaIso: string;
  slots: string[];
}

const JS_DAY_TO_WEEKDAY_MAP: WeekdayCode[] = [
  "Dom",
  "Lun",
  "Mar",
  "Mié",
  "Jue",
  "Vie",
  "Sáb",
];

const MONTHS_SHORT_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

export function isVisitDateTimePast(
  fechaIso?: string,
  time?: string,
  now: Date = new Date()
): boolean {
  if (!fechaIso) return false;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaIso.trim());
  if (!dateMatch) return false;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  if (!time) {
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const targetStart = new Date(year, month - 1, day).getTime();
    return targetStart < todayStart;
  }
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!timeMatch) return false;
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const target = new Date(year, month - 1, day, hour, minute, 0, 0);
  return target.getTime() <= now.getTime();
}

export function buildUpcomingVisitDates(
  schedule: LandlordVisitSchedule | undefined,
  limit = 7,
  now: Date = new Date()
): UpcomingVisitDateOption[] {
  const result: UpcomingVisitDateOption[] = [];
  for (let offset = 0; offset <= 14 && result.length < limit; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset
    );
    const weekday = JS_DAY_TO_WEEKDAY_MAP[candidate.getDay()];
    const yyyy = candidate.getFullYear();
    const mm = String(candidate.getMonth() + 1).padStart(2, "0");
    const dd = String(candidate.getDate()).padStart(2, "0");
    const fechaIso = `${yyyy}-${mm}-${dd}`;
    const rawSlots = getSlotsForWeekday(schedule, weekday);
    const futureSlots = rawSlots.filter(
      (s) => !isVisitDateTimePast(fechaIso, s, now)
    );
    // Si es hoy (offset 0) y ya pasaron todos los horarios del día, se omite hoy del selector
    if (offset === 0 && futureSlots.length === 0) {
      continue;
    }
    result.push({
      label: `${weekday} ${candidate.getDate()} ${MONTHS_SHORT_ES[candidate.getMonth()]}`,
      weekday,
      fechaIso,
      slots: futureSlots,
    });
  }
  return result;
}
