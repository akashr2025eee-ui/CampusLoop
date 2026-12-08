import { models } from "../models/Content.js";

export async function sendUpcomingEventReminders(io) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const reminders = [
    { model: models.Event, field: "event", query: { status: "upcoming" } },
    { model: models.ClubEvent, field: "clubEvent", query: {} }
  ];
  for (const { model, field, query } of reminders) {
    const events = await model.find({
      ...query, date: { $gt: now, $lte: cutoff }, participants: { $exists: true, $ne: [] }
    }).select("title date participants").limit(500);

    for (const event of events) {
      const existing = await models.Notification.find({ [field]: event.id, type: "event-reminder" }).select("recipient");
      const sentTo = new Set(existing.map((notification) => String(notification.recipient)));
      for (const recipientId of event.participants) {
        if (sentTo.has(String(recipientId))) continue;
        try {
          const notification = await models.Notification.create({
            recipient: recipientId,
            type: "event-reminder",
            message: `Reminder: ${event.title} is coming up within 24 hours`,
            link: "/events",
            [field]: event.id
          });
          io.to(`user:${recipientId}`).emit("notification:new", notification);
          sentTo.add(String(recipientId));
        } catch (error) {
          if (error.code !== 11000) throw error;
        }
      }
    }
  }
}

export function startEventReminders(io) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await sendUpcomingEventReminders(io); }
    catch (error) { console.error("Could not send upcoming event reminders", error); }
    finally { running = false; }
  };
  run();
  return setInterval(run, 5 * 60 * 1000);
}
