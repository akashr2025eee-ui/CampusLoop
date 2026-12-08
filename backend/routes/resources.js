import { Router } from "express";
import rateLimit from "express-rate-limit";
import { models } from "../models/Content.js";
import User from "../models/User.js";
import { openRouter } from "../config/ai.js";
import { allowRoles, protect } from "../middleware/auth.js";

const router = Router();
const definitions = {
  posts: { model: "Post", owner: "author", fields: ["content", "image", "category", "department"], populate: [{ path: "author", select: "name avatar department" }, { path: "comments.author", select: "name avatar department" }, { path: "comments.replies.author", select: "name avatar department" }], searchable: ["content", "category", "department"], filters: ["category", "department"] },
  announcements: { model: "Announcement", owner: "author", fields: ["title", "content", "department", "pinned", "attachment", "expiresAt"], roles: ["admin", "faculty"], populate: [{ path: "author", select: "name avatar" }], searchable: ["title", "content", "department"], filters: ["department", "pinned"] },
  events: { model: "Event", owner: "author", fields: ["title", "description", "category", "date", "time", "venue", "image", "registrationDeadline", "maxParticipants", "status"], populate: [{ path: "author", select: "name avatar department" }, { path: "participants", select: "name avatar department" }], searchable: ["title", "description", "venue", "category"], filters: ["category", "status"] },
  clubs: { model: "Club", owner: "createdBy", fields: ["name", "description", "department", "logo"], populate: [{ path: "createdBy", select: "name avatar department" }, { path: "members", select: "name avatar department" }], searchable: ["name", "description", "department"], filters: ["department"] },
  materials: { model: "StudyMaterial", owner: "uploadedBy", fields: ["title", "subject", "department", "semester", "type", "fileUrl"], populate: [{ path: "uploadedBy", select: "name avatar department" }], searchable: ["title", "subject", "department", "semester"], filters: ["department", "semester", "subject", "type"] },
  "lost-found": { model: "LostFound", owner: "author", fields: ["title", "description", "kind", "location", "date", "image", "status"], populate: [{ path: "author", select: "name email avatar" }], searchable: ["title", "description", "location", "kind"], filters: ["kind", "status"] },
  marketplace: { model: "MarketplaceProduct", owner: "seller", fields: ["title", "description", "category", "price", "image", "status"], populate: [{ path: "seller", select: "name email avatar" }], searchable: ["title", "description", "category"], filters: ["category", "status"] },
  notifications: { model: "Notification", owner: "recipient", fields: [], populate: [{ path: "actor", select: "name avatar" }], searchable: ["message", "type"], filters: ["read"] },
  reports: { model: "Report", owner: "reporter", fields: ["targetType", "targetId", "reason"], populate: ["reporter"], searchable: ["reason", "targetType", "status"], filters: ["status"], readRoles: ["admin"] }
};

const cleanQuery = (query) => {
  const { page = 1, limit = 20, search, ...filters } = query;
  return {
    page: Math.max(1, Number(page) || 1),
    limit: Math.min(100, Math.max(1, Number(limit) || 20)),
    search: typeof search === "string" ? search.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "",
    filters
  };
};

async function notify(req, recipient, type, message, link) {
  const notification = await models.Notification.create({
    recipient, actor: req.user.id, type, message, link
  });
  await notification.populate("actor", "name avatar");
  req.app.get("io").to(`user:${recipient}`).emit("notification:new", notification);
}
async function requireClubMember(req, clubId) {
  if (req.user.role === "admin") return true;
  return Boolean(await models.Club.exists({ _id: clubId, members: req.user.id }));
}
const pickFields = (body, fields) => Object.fromEntries(
  Object.entries(body || {}).filter(([key]) => fields.includes(key))
);
function eventDeadlineError(dateValue, deadlineValue) {
  const eventDate = new Date(dateValue);
  if (Number.isNaN(eventDate.getTime())) return "A valid event date is required";
  if (deadlineValue === undefined || deadlineValue === null || deadlineValue === "") return null;
  const deadline = new Date(deadlineValue);
  if (Number.isNaN(deadline.getTime()) || deadline >= eventDate) return "Registration deadline must be before the event";
  return null;
}

router.use(protect);
router.post("/events/discover", rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }), async (req, res) => {
  const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (!query) return res.status(400).json({ message: "Tell us what kind of college events you're looking for." });
  if (query.length > 300) return res.status(400).json({ message: "Your search must be 300 characters or fewer." });
  if (!openRouter) return res.status(503).json({ message: "AI event search is not configured. Add an OpenRouter API key to the backend environment." });

  try {
    const completion = await openRouter.chat.completions.create({
      model: process.env.OPENROUTER_EVENT_MODEL || "openrouter/auto",
      plugins: [{ id: "web", max_results: 8 }],
      temperature: 0.2,
      max_tokens: 1000,
      messages: [
        {
          role: "system",
          content: "You help students discover college events in Tamil Nadu, India. Use current web search results only. Recommend only events with a credible source, clearly distinguish confirmed details from missing details, and never invent event names, dates, venues, fees, or registration links. Prefer events that have not yet happened. If you cannot verify any upcoming events, say so plainly. Keep the answer concise and include a numbered source reference like [1] for each event."
        },
        {
          role: "user",
          content: `Find college events in Tamil Nadu matching these preferences: ${query}. Include the event date, city or venue, and registration details when verified. Cite each result.`
        }
      ]
    });
    const message = completion.choices[0]?.message;
    const citations = (message?.annotations || [])
      .filter((annotation) => annotation.type === "url_citation" && annotation.url_citation?.url)
      .map(({ url_citation: citation }) => {
        try {
          const url = new URL(citation.url);
          return url.protocol === "https:" || url.protocol === "http:"
            ? { title: citation.title || url.hostname, url: url.href }
            : null;
        } catch {
          return null;
        }
      })
      .filter((citation, index, sources) => citation && sources.findIndex((source) => source?.url === citation.url) === index);
    res.json({
      answer: typeof message?.content === "string" ? message.content : "No event results were returned. Please try another search.",
      citations,
      searchedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error("OpenRouter event discovery failed:", error.message);
    res.status(502).json({ message: "AI event search is temporarily unavailable. Please try again shortly." });
  }
});
router.patch("/notifications/read-all", async (req, res, next) => {
  try {
    await models.Notification.updateMany({ recipient: req.user.id }, { read: true });
    res.json({ message: "Notifications marked as read" });
  } catch (error) { next(error); }
});
for (const [path, config] of Object.entries(definitions)) {
  const Model = models[config.model];
  const base = `/${path}`;
  const roleGuard = config.roles ? allowRoles(...config.roles) : (req, res, next) => next();
  router.get(base, config.readRoles ? allowRoles(...config.readRoles) : (req, res, next) => next(), async (req, res, next) => {
    try {
      const { page, limit, search, filters: rawFilters } = cleanQuery(req.query);
      const query = Object.fromEntries(Object.entries(rawFilters)
        .filter(([key, value]) => config.filters?.includes(key) && typeof value === "string")
        .map(([key, value]) => [key, ["pinned", "read"].includes(key) ? value === "true" : value]));
      if (config.owner === "recipient") query.recipient = req.user.id;
      if (config.model === "Announcement") query.$and = [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }];
      if (search) query.$or = config.searchable.map((key) => ({ [key]: { $regex: search, $options: "i" } }));
      const [items, total] = await Promise.all([
        Model.find(query).populate(config.populate).sort({ pinned: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
        Model.countDocuments(query)
      ]);
      res.json({ items, page, pages: Math.ceil(total / limit), total });
    } catch (error) { next(error); }
  });
  router.post(base, roleGuard, async (req, res, next) => {
    try {
      if (!config.fields.length) return res.status(405).json({ message: "Creating this resource is not supported" });
      const fields = pickFields(req.body, config.fields);
      if (config.model === "Event") {
        const deadlineError = eventDeadlineError(fields.date, fields.registrationDeadline);
        if (deadlineError) return res.status(400).json({ message: deadlineError });
        if (fields.registrationDeadline === "") delete fields.registrationDeadline;
      }
      const item = await Model.create({
        ...fields,
        [config.owner]: req.user.id,
        ...(config.model === "Club" ? { members: [req.user.id] } : {})
      });
      if (config.model === "Announcement") {
        const recipients = await User.find({ isActive: true, _id: { $ne: req.user.id } }).select("_id");
        if (recipients.length) await models.Notification.insertMany(recipients.map(({ id }) => ({
          recipient: id, actor: req.user.id, type: "announcement", message: item.title, link: "/announcements"
        })));
        recipients.forEach(({ id }) => req.app.get("io").to(`user:${id}`).emit("notification:new", { type: "announcement", message: item.title, link: "/announcements" }));
      }
      res.status(201).json({ item: await item.populate(config.populate) });
    } catch (error) { next(error); }
  });
  router.patch(`${base}/:id`, async (req, res, next) => {
    try {
      const item = await Model.findById(req.params.id);
      if (!item) return res.status(404).json({ message: "Record not found" });
      if (String(item[config.owner]) !== req.user.id && req.user.role !== "admin" && !config.roles?.includes(req.user.role)) return res.status(403).json({ message: "You cannot edit this record" });
      const updates = pickFields(req.body, config.fields);
      if (config.model === "Event") {
        const deadline = updates.registrationDeadline === "" ? null : updates.registrationDeadline ?? item.registrationDeadline;
        const deadlineError = eventDeadlineError(updates.date ?? item.date, deadline);
        if (deadlineError) return res.status(400).json({ message: deadlineError });
        if (updates.registrationDeadline === "") updates.registrationDeadline = null;
      }
      Object.assign(item, updates);
      await item.save();
      res.json({ item: await item.populate(config.populate) });
    } catch (error) { next(error); }
  });
  router.delete(`${base}/:id`, async (req, res, next) => {
    try {
      const item = await Model.findById(req.params.id);
      if (!item) return res.status(404).json({ message: "Record not found" });
      if (String(item[config.owner]) !== req.user.id && req.user.role !== "admin" && !config.roles?.includes(req.user.role)) return res.status(403).json({ message: "You cannot delete this record" });
      await item.deleteOne();
      res.json({ message: "Record deleted" });
    } catch (error) { next(error); }
  });
}

router.get("/comments", async (req, res, next) => {
  try {
    if (typeof req.query.postId !== "string") return res.status(400).json({ message: "postId is required" });
    const post = await models.Post.findById(req.query.postId).select("comments")
      .populate("comments.author", "name avatar department")
      .populate("comments.replies.author", "name avatar department");
    if (!post) return res.status(404).json({ message: "Post not found" });
    res.json({ items: post.comments });
  } catch (error) { next(error); }
});
router.post("/comments", async (req, res, next) => {
  try {
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (typeof req.body.postId !== "string" || !text || text.length > 2000) return res.status(400).json({ message: "A post and comment between 1 and 2000 characters are required" });
    const post = await models.Post.findById(req.body.postId);
    if (!post) return res.status(404).json({ message: "Post not found" });
    post.comments.push({ author: req.user.id, text });
    await post.save();
    if (String(post.author) !== req.user.id) await notify(req, post.author, "comment", `${req.user.name} commented on your post`, "/feed");
    await post.populate([
      { path: "comments.author", select: "name avatar department" },
      { path: "comments.replies.author", select: "name avatar department" }
    ]);
    res.status(201).json({ comments: post.comments });
  } catch (error) { next(error); }
});

router.get("/users", allowRoles("admin"), async (req, res, next) => {
  try {
    const { page, limit, search, filters } = cleanQuery(req.query);
    const query = {
      ...(typeof filters.role === "string" ? { role: filters.role } : {}),
      ...(typeof filters.isActive === "string" ? { isActive: filters.isActive === "true" } : {}),
      ...(search ? { $or: ["name", "email", "department"].map((key) => ({ [key]: { $regex: search, $options: "i" } })) } : {})
    };
    const [items, total] = await Promise.all([User.find(query).select("name email role college department yearOfStudy avatar isActive createdAt").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), User.countDocuments(query)]);
    res.json({ items, page, pages: Math.ceil(total / limit), total });
  } catch (error) { next(error); }
});
router.patch("/users/:id", allowRoles("admin"), async (req, res, next) => {
  try {
    const allowed = ["name", "email", "role", "department", "college", "isActive"];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }).select("name email role college department yearOfStudy avatar isActive createdAt");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (error) { next(error); }
});

router.post("/posts/:id/like", async (req, res, next) => {
  try {
    const post = await models.Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    const idx = post.likes.findIndex((id) => String(id) === req.user.id);
    if (idx < 0) post.likes.push(req.user.id); else post.likes.splice(idx, 1);
    await post.save();
    if (idx < 0 && String(post.author) !== req.user.id) await notify(req, post.author, "like", `${req.user.name} liked your post`, "/feed");
    res.json({ liked: idx < 0, likes: post.likes.length });
  } catch (error) { next(error); }
});
router.post("/posts/:id/comments", async (req, res, next) => {
  try {
    const post = await models.Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (typeof req.body.text !== "string" || !req.body.text.trim()) return res.status(400).json({ message: "Comment cannot be empty" });
    post.comments.push({ author: req.user.id, text: req.body.text.trim() });
    await post.save();
    if (String(post.author) !== req.user.id) await notify(req, post.author, "comment", `${req.user.name} commented on your post`, "/feed");
    await post.populate([
      { path: "comments.author", select: "name avatar department" },
      { path: "comments.replies.author", select: "name avatar department" }
    ]);
    res.status(201).json({ comments: post.comments });
  } catch (error) { next(error); }
});
router.post("/posts/:id/comments/:commentId/replies", async (req, res, next) => {
  try {
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > 2000) return res.status(400).json({ message: "Reply must be between 1 and 2000 characters" });
    const post = await models.Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    const comment = post.comments.id(req.params.commentId);
    if (!comment) return res.status(404).json({ message: "Comment not found" });
    comment.replies.push({ author: req.user.id, text });
    await post.save();
    if (String(comment.author) !== req.user.id) await notify(req, comment.author, "comment-reply", `${req.user.name} replied to your comment`, "/feed");
    await post.populate([
      { path: "comments.author", select: "name avatar department" },
      { path: "comments.replies.author", select: "name avatar department" }
    ]);
    res.status(201).json({ comments: post.comments });
  } catch (error) { next(error); }
});
router.post("/events/:id/register", async (req, res, next) => {
  try {
    const event = await models.Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Event not found" });
    if (event.status !== "upcoming" || (event.registrationDeadline && event.registrationDeadline <= new Date())) return res.status(400).json({ message: "Registration is closed" });
    if (event.maxParticipants && event.participants.length >= event.maxParticipants) return res.status(400).json({ message: "This event is full" });
    if (!event.participants.some((id) => String(id) === req.user.id)) event.participants.push(req.user.id);
    await event.save();
    await notify(req, req.user.id, "event-registration", `You're registered for ${event.title}`, "/events");
    res.json({ registered: true, participants: event.participants.length });
  } catch (error) { next(error); }
});
router.delete("/events/:id/register", async (req, res, next) => {
  try {
    const event = await models.Event.findByIdAndUpdate(req.params.id, { $pull: { participants: req.user.id } }, { new: true });
    if (!event) return res.status(404).json({ message: "Event not found" });
    res.json({ registered: false, participants: event.participants.length });
  } catch (error) { next(error); }
});
router.get("/events/:id/participants", async (req, res, next) => {
  try {
    const event = await models.Event.findById(req.params.id).select("participants").populate("participants", "name avatar department yearOfStudy");
    if (!event) return res.status(404).json({ message: "Event not found" });
    res.json({ items: event.participants });
  } catch (error) { next(error); }
});
router.post("/clubs/:id/join", async (req, res, next) => {
  try {
    const club = await models.Club.findByIdAndUpdate(req.params.id, { $addToSet: { members: req.user.id } }, { new: true }).populate("members", "name avatar department");
    if (!club) return res.status(404).json({ message: "Club not found" });
    if (String(club.createdBy) !== req.user.id) await notify(req, club.createdBy, "club-update", `${req.user.name} joined ${club.name}`, "/clubs");
    res.json({ joined: true, item: club });
  } catch (error) { next(error); }
});
router.delete("/clubs/:id/join", async (req, res, next) => {
  try {
    const membership = await models.Club.findById(req.params.id).select("createdBy");
    if (!membership) return res.status(404).json({ message: "Club not found" });
    if (String(membership.createdBy) === req.user.id) return res.status(400).json({ message: "The club creator cannot leave their own club" });
    const club = await models.Club.findByIdAndUpdate(req.params.id, { $pull: { members: req.user.id } }, { new: true });
    res.json({ joined: false, item: club });
  } catch (error) { next(error); }
});

router.get("/clubs/:id/announcements", async (req, res, next) => {
  try {
    const club = await models.Club.findById(req.params.id).select("announcements");
    if (!club) return res.status(404).json({ message: "Club not found" });
    const items = await models.Club.populate(club, { path: "announcements.author", select: "name avatar" });
    res.json({ items: items.announcements.slice().reverse() });
  } catch (error) { next(error); }
});
router.post("/clubs/:id/announcements", async (req, res, next) => {
  try {
    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const content = typeof req.body.content === "string" ? req.body.content.trim() : "";
    if (!title || title.length > 200 || !content || content.length > 5000) {
      return res.status(400).json({ message: "A title and announcement text (up to 5000 characters) are required" });
    }
    const club = await models.Club.findById(req.params.id).select("name members announcements");
    if (!club) return res.status(404).json({ message: "Club not found" });
    if (!await requireClubMember(req, club.id)) return res.status(403).json({ message: "Join this club before posting an announcement" });
    club.announcements.push({ author: req.user.id, title, content });
    await club.save();
    await club.populate("announcements.author", "name avatar");
    const announcement = club.announcements[club.announcements.length - 1];
    await Promise.all(club.members.filter((id) => String(id) !== req.user.id)
      .map((memberId) => notify(req, memberId, "club-update", `${club.name}: ${title}`, "/clubs")));
    res.status(201).json({ item: announcement });
  } catch (error) { next(error); }
});
router.patch("/clubs/:id/announcements/:announcementId", async (req, res, next) => {
  try {
    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const content = typeof req.body.content === "string" ? req.body.content.trim() : "";
    if (!title || title.length > 200 || !content || content.length > 5000) {
      return res.status(400).json({ message: "A title and announcement text (up to 5000 characters) are required" });
    }
    const club = await models.Club.findById(req.params.id).select("announcements");
    if (!club) return res.status(404).json({ message: "Club not found" });
    const announcement = club.announcements.id(req.params.announcementId);
    if (!announcement) return res.status(404).json({ message: "Announcement not found" });
    if (String(announcement.author) !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "You cannot edit this club announcement" });
    }
    announcement.title = title;
    announcement.content = content;
    await club.save();
    await club.populate("announcements.author", "name avatar");
    res.json({ item: club.announcements.id(req.params.announcementId) });
  } catch (error) { next(error); }
});
router.delete("/clubs/:id/announcements/:announcementId", async (req, res, next) => {
  try {
    const club = await models.Club.findById(req.params.id).select("announcements");
    if (!club) return res.status(404).json({ message: "Club not found" });
    const announcement = club.announcements.id(req.params.announcementId);
    if (!announcement) return res.status(404).json({ message: "Announcement not found" });
    if (String(announcement.author) !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "You cannot delete this club announcement" });
    }
    announcement.deleteOne();
    await club.save();
    res.json({ message: "Club announcement deleted" });
  } catch (error) { next(error); }
});

router.get("/clubs/:id/discussions", async (req, res, next) => {
  try {
    const club = await models.Club.findById(req.params.id).select("_id");
    if (!club) return res.status(404).json({ message: "Club not found" });
    const items = await models.ClubDiscussion.find({ club: club.id })
      .populate("author", "name avatar department")
      .populate("replies.author", "name avatar")
      .sort({ createdAt: -1 }).limit(50);
    res.json({ items });
  } catch (error) { next(error); }
});
router.post("/clubs/:id/discussions", async (req, res, next) => {
  try {
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > 5000) return res.status(400).json({ message: "Discussion must be between 1 and 5000 characters" });
    const club = await models.Club.findById(req.params.id).select("name createdBy");
    if (!club) return res.status(404).json({ message: "Club not found" });
    if (!await requireClubMember(req, club.id)) return res.status(403).json({ message: "Join this club before posting in its discussions" });
    const item = await models.ClubDiscussion.create({ club: club.id, author: req.user.id, text });
    await item.populate("author", "name avatar department");
    if (String(club.createdBy) !== req.user.id) await notify(req, club.createdBy, "club-update", `New discussion in ${club.name}`, "/clubs");
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
router.post("/clubs/:id/discussions/:discussionId/replies", async (req, res, next) => {
  try {
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text || text.length > 2000) return res.status(400).json({ message: "Reply must be between 1 and 2000 characters" });
    const club = await models.Club.findById(req.params.id).select("_id");
    if (!club) return res.status(404).json({ message: "Club not found" });
    if (!await requireClubMember(req, club.id)) return res.status(403).json({ message: "Join this club before replying to discussions" });
    const item = await models.ClubDiscussion.findOne({ _id: req.params.discussionId, club: club.id });
    if (!item) return res.status(404).json({ message: "Discussion not found" });
    item.replies.push({ author: req.user.id, text });
    await item.save();
    await item.populate([
      { path: "author", select: "name avatar department" },
      { path: "replies.author", select: "name avatar" }
    ]);
    if (String(item.author._id || item.author) !== req.user.id) {
      await notify(req, item.author._id || item.author, "club-update", `${req.user.name} replied to your club discussion`, "/clubs");
    }
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
router.delete("/clubs/:id/discussions/:discussionId", async (req, res, next) => {
  try {
    const item = await models.ClubDiscussion.findOne({ _id: req.params.discussionId, club: req.params.id });
    if (!item) return res.status(404).json({ message: "Discussion not found" });
    if (String(item.author) !== req.user.id && req.user.role !== "admin") return res.status(403).json({ message: "You cannot delete this discussion" });
    await item.deleteOne();
    res.json({ message: "Discussion deleted" });
  } catch (error) { next(error); }
});
router.get("/clubs/:id/events", async (req, res, next) => {
  try {
    const club = await models.Club.findById(req.params.id).select("_id");
    if (!club) return res.status(404).json({ message: "Club not found" });
    const items = await models.ClubEvent.find({ club: club.id })
      .populate("createdBy", "name avatar")
      .populate("participants", "name avatar department")
      .sort({ date: 1 }).limit(50);
    res.json({ items });
  } catch (error) { next(error); }
});
router.patch("/clubs/:id/events/:eventId", async (req, res, next) => {
  try {
    const item = await models.ClubEvent.findOne({ _id: req.params.eventId, club: req.params.id });
    if (!item) return res.status(404).json({ message: "Club event not found" });
    if (String(item.createdBy) !== req.user.id && req.user.role !== "admin") {
      return res.status(403).json({ message: "You cannot edit this club event" });
    }
    const club = await models.Club.findById(item.club).select("name members");
    if (!club) return res.status(404).json({ message: "Club not found" });
    const updates = {};
    if (req.body.title !== undefined) {
      if (typeof req.body.title !== "string" || !req.body.title.trim() || req.body.title.trim().length > 200) {
        return res.status(400).json({ message: "Event title is required and must be 200 characters or fewer" });
      }
      updates.title = req.body.title.trim();
    }
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== "string" || req.body.description.length > 5000) {
        return res.status(400).json({ message: "Event description must be 5000 characters or fewer" });
      }
      updates.description = req.body.description.trim();
    }
    if (req.body.venue !== undefined) {
      if (typeof req.body.venue !== "string" || !req.body.venue.trim() || req.body.venue.trim().length > 200) {
        return res.status(400).json({ message: "Event venue is required and must be 200 characters or fewer" });
      }
      updates.venue = req.body.venue.trim();
    }
    if (req.body.date !== undefined) {
      if (typeof req.body.date !== "string" || Number.isNaN(Date.parse(req.body.date)) || new Date(req.body.date) <= new Date()) {
        return res.status(400).json({ message: "Choose a valid future event date" });
      }
      updates.date = new Date(req.body.date);
    }
    if (!Object.keys(updates).length) return res.status(400).json({ message: "Provide at least one event field to update" });
    Object.assign(item, updates);
    await item.save();
    await item.populate([
      { path: "createdBy", select: "name avatar" },
      { path: "participants", select: "name avatar department" }
    ]);
    const recipients = new Set([
      ...club.members.map((memberId) => String(memberId)),
      ...item.participants.map((participant) => String(participant._id || participant))
    ]);
    await Promise.all([...recipients]
      .filter((recipientId) => recipientId !== req.user.id)
      .map((recipientId) => notify(req, recipientId, "club-update", `${club.name} event updated: ${item.title}`, "/clubs")));
    res.json({ item });
  } catch (error) { next(error); }
});
router.post("/clubs/:id/events", async (req, res, next) => {
  try {
    const { title, description, date, venue } = req.body;
    if (typeof title !== "string" || !title.trim() || title.length > 200 ||
      typeof venue !== "string" || !venue.trim() || venue.length > 200 ||
      typeof date !== "string" || Number.isNaN(Date.parse(date)) || new Date(date) <= new Date() ||
      (description != null && (typeof description !== "string" || description.length > 5000))) {
      return res.status(400).json({ message: "Event title, valid date, and venue are required" });
    }
    const club = await models.Club.findById(req.params.id).select("name");
    if (!club) return res.status(404).json({ message: "Club not found" });
    if (!await requireClubMember(req, club.id)) return res.status(403).json({ message: "Join this club before creating club events" });
    const item = await models.ClubEvent.create({ club: club.id, createdBy: req.user.id, title: title.trim(), description, date, venue: venue.trim() });
    await item.populate("createdBy", "name avatar");
    const members = await models.Club.findById(club.id).select("members");
    await Promise.all(members.members.filter((id) => String(id) !== req.user.id)
      .map((memberId) => notify(req, memberId, "club-update", `New event from ${club.name}: ${item.title}`, "/clubs")));
    res.status(201).json({ item });
  } catch (error) { next(error); }
});
router.post("/clubs/:id/events/:eventId/register", async (req, res, next) => {
  try {
    if (!await requireClubMember(req, req.params.id)) return res.status(403).json({ message: "Join this club before registering for its events" });
    const event = await models.ClubEvent.findOneAndUpdate(
      { _id: req.params.eventId, club: req.params.id, date: { $gt: new Date() } },
      { $addToSet: { participants: req.user.id } }, { new: true }
    ).populate("participants", "name avatar department");
    if (!event) return res.status(404).json({ message: "Upcoming club event not found" });
    res.json({ item: event, registered: true });
  } catch (error) { next(error); }
});
router.delete("/clubs/:id/events/:eventId/register", async (req, res, next) => {
  try {
    if (!await requireClubMember(req, req.params.id)) return res.status(403).json({ message: "Join this club to manage event registration" });
    const event = await models.ClubEvent.findOneAndUpdate(
      { _id: req.params.eventId, club: req.params.id },
      { $pull: { participants: req.user.id } }, { new: true }
    ).populate("participants", "name avatar department");
    if (!event) return res.status(404).json({ message: "Club event not found" });
    res.json({ item: event, registered: false });
  } catch (error) { next(error); }
});
router.delete("/clubs/:id/events/:eventId", async (req, res, next) => {
  try {
    const event = await models.ClubEvent.findOne({ _id: req.params.eventId, club: req.params.id });
    if (!event) return res.status(404).json({ message: "Club event not found" });
    if (String(event.createdBy) !== req.user.id && req.user.role !== "admin") return res.status(403).json({ message: "You cannot delete this club event" });
    await event.deleteOne();
    res.json({ message: "Club event deleted" });
  } catch (error) { next(error); }
});

export default router;
