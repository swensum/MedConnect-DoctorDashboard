import { prisma } from "./prisma.js";
import { DAY, npDateString, npDayStart, npWeekday } from "./time.js";

const MAX_DAYS_AHEAD = 30;

/**
 * Bookable slots of one doctor on one Nepal date ("2026-12-07").
 *
 *   weekly sessions (Mon 10:00-12:00, 20-min slots)
 *     -> 10:00, 10:20, 10:40, ... 11:40
 *     -> minus times already in the past
 *     -> minus times another patient already holds (pending / upcoming / completed)
 */
export async function slotsFor(doctor, dateStr) {
  const dayStart = npDayStart(dateStr);
  if (!dayStart) return [];

  // only today up to 30 days ahead
  const todayStart = npDayStart(npDateString(new Date()));
  if (dayStart < todayStart || dayStart > new Date(todayStart.getTime() + MAX_DAYS_AHEAD * DAY)) return [];

  const dayEnd = new Date(dayStart.getTime() + DAY);

  const [sessions, taken] = await Promise.all([
    prisma.availabilitySession.findMany({
      where: { doctorId: doctor.id, day: npWeekday(dateStr) },
      orderBy: { fromMin: "asc" },
    }),
    prisma.appointment.findMany({
      where: { doctorId: doctor.id, startsAt: { gte: dayStart, lt: dayEnd }, status: { not: "declined" } },
      select: { startsAt: true },
    }),
  ]);

  const takenTimes = new Set(taken.map((a) => a.startsAt.getTime()));
  const now = Date.now();
  const slots = [];

  for (const s of sessions) {
    const video = s.type === "video";
    for (let m = s.fromMin; m + doctor.slotMinutes <= s.toMin; m += doctor.slotMinutes) {
      const startsAt = new Date(dayStart.getTime() + m * 60000);
      if (startsAt.getTime() <= now || takenTimes.has(startsAt.getTime())) continue;

      slots.push({
        startsAt,
        type: video ? "Video" : "Onsite",
        place: video ? null : s.place,
        fee: video ? doctor.videoFee ?? doctor.fee : doctor.onsiteFee ?? doctor.fee,
      });
    }
  }
  return slots;
}