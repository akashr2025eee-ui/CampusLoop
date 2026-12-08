import mongoose from "mongoose";

const { Schema } = mongoose;
const ref = (model) => ({ type: Schema.Types.ObjectId, ref: model });

const schemas = {
  Post: new Schema({
    author: { ...ref("User"), required: true }, content: { type: String, required: true, maxlength: 5000 },
    image: String, category: { type: String, enum: ["General", "Academic", "Technology", "Events", "Sports", "Entertainment", "Help & Support"], default: "General" },
    department: String, likes: [ref("User")], comments: [{
      author: ref("User"), text: { type: String, required: true, maxlength: 2000 },
      replies: [{ author: ref("User"), text: { type: String, required: true, maxlength: 2000 }, createdAt: { type: Date, default: Date.now } }],
      createdAt: { type: Date, default: Date.now }
    }]
  }, { timestamps: true }),
  Announcement: new Schema({
    author: ref("User"), title: { type: String, required: true, maxlength: 200 }, content: { type: String, required: true, maxlength: 10000 },
    department: String, pinned: { type: Boolean, default: false }, attachment: String, expiresAt: Date
  }, { timestamps: true }),
  Event: new Schema({
    author: ref("User"), title: { type: String, required: true, maxlength: 200 }, description: { type: String, required: true, maxlength: 10000 },
    category: { type: String, enum: ["Technical", "Cultural", "Sports", "Workshops", "Hackathons", "Seminars"], default: "Technical" },
    date: { type: Date, required: true }, time: String, venue: { type: String, required: true }, image: String,
    registrationDeadline: Date, maxParticipants: { type: Number, min: 1 }, participants: [ref("User")], status: { type: String, enum: ["upcoming", "ongoing", "completed", "cancelled"], default: "upcoming" }
  }, { timestamps: true }),
  Club: new Schema({
    createdBy: ref("User"), name: { type: String, required: true, trim: true, maxlength: 100 }, description: { type: String, required: true, maxlength: 3000 },
    department: String, logo: String, members: [ref("User")], announcements: [{
      author: ref("User"), title: { type: String, required: true, maxlength: 200 },
      content: { type: String, required: true, maxlength: 5000 }, createdAt: { type: Date, default: Date.now }
    }]
  }, { timestamps: true }),
  ClubDiscussion: new Schema({
    club: { ...ref("Club"), required: true }, author: { ...ref("User"), required: true },
    text: { type: String, required: true, maxlength: 5000 },
    replies: [{ author: ref("User"), text: { type: String, required: true, maxlength: 2000 }, createdAt: { type: Date, default: Date.now } }]
  }, { timestamps: true }),
  ClubEvent: new Schema({
    club: { ...ref("Club"), required: true }, createdBy: { ...ref("User"), required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, maxlength: 5000, default: "" },
    date: { type: Date, required: true }, venue: { type: String, required: true, maxlength: 200 },
    participants: [ref("User")]
  }, { timestamps: true }),
  StudyMaterial: new Schema({
    uploadedBy: ref("User"), title: { type: String, required: true, maxlength: 200 }, subject: String,
    department: String, semester: String, type: { type: String, enum: ["Notes", "Question Paper", "Assignment", "Other"], default: "Notes" }, fileUrl: { type: String, required: true }
  }, { timestamps: true }),
  LostFound: new Schema({
    author: ref("User"), title: { type: String, required: true, maxlength: 150 }, description: { type: String, maxlength: 3000 },
    kind: { type: String, enum: ["lost", "found"], required: true }, location: String, date: Date, image: String, status: { type: String, enum: ["open", "recovered"], default: "open" }
  }, { timestamps: true }),
  MarketplaceProduct: new Schema({
    seller: ref("User"), title: { type: String, required: true, maxlength: 150 }, description: { type: String, maxlength: 3000 },
    category: { type: String, enum: ["Books", "Electronics", "Accessories", "Other"], default: "Other" }, price: { type: Number, required: true, min: 0 },
    image: String, status: { type: String, enum: ["available", "sold"], default: "available" }
  }, { timestamps: true }),
  Notification: new Schema({
    recipient: { ...ref("User"), required: true }, actor: ref("User"), type: { type: String, required: true },
    message: { type: String, required: true, maxlength: 300 }, link: String,
    event: ref("Event"), clubEvent: ref("ClubEvent"), read: { type: Boolean, default: false }
  }, { timestamps: true }),
  Report: new Schema({
    reporter: ref("User"), targetType: { type: String, required: true }, targetId: String,
    reason: { type: String, required: true, maxlength: 2000 }, status: { type: String, enum: ["open", "reviewed", "resolved"], default: "open" }
  }, { timestamps: true }),
  Conversation: new Schema({ participants: [ref("User")], lastMessage: ref("Message") }, { timestamps: true }),
  Message: new Schema({ conversation: ref("Conversation"), sender: ref("User"), text: { type: String, required: true, maxlength: 5000 }, readAt: Date }, { timestamps: true }),
  EventRegistration: new Schema({ event: ref("Event"), user: ref("User") }, { timestamps: true }),
  ClubMembership: new Schema({ club: ref("Club"), user: ref("User") }, { timestamps: true }),
  Comment: new Schema({ post: ref("Post"), author: ref("User"), text: { type: String, required: true, maxlength: 2000 } }, { timestamps: true })
};

schemas.EventRegistration.index({ event: 1, user: 1 }, { unique: true });
schemas.ClubMembership.index({ club: 1, user: 1 }, { unique: true });
schemas.Conversation.index({ participants: 1 });
schemas.Notification.index({ recipient: 1, read: 1, createdAt: -1 });
schemas.Notification.index(
  { recipient: 1, event: 1, type: 1 },
  { unique: true, partialFilterExpression: { event: { $exists: true } } }
);
schemas.Notification.index(
  { recipient: 1, clubEvent: 1, type: 1 },
  { unique: true, partialFilterExpression: { clubEvent: { $exists: true } } }
);
schemas.Post.index({ createdAt: -1 });
schemas.ClubDiscussion.index({ club: 1, createdAt: -1 });
schemas.ClubEvent.index({ club: 1, date: 1 });

export const models = Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [name, mongoose.models[name] || mongoose.model(name, schema)]));
