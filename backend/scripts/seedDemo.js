import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { models } from "../models/Content.js";
import User from "../models/User.js";

const demoDatabaseUri = "mongodb://127.0.0.1:27017/campusloop_demo";
const college = "CampusLoop Demo College, Chennai";
const counts = {};

async function ensureRecord(name, Model, filter, values) {
  const result = await Model.updateOne(filter, { $setOnInsert: values }, { upsert: true });
  counts[name] = (counts[name] || 0) + (result.upsertedCount || 0);
  return Model.findOne(filter);
}

async function ensureUser({ email, name, role, department, yearOfStudy = "" }) {
  const password = randomBytes(18).toString("base64url");
  let user = await User.findOne({ email }).select("+password");
  const passwordHash = await bcrypt.hash(password, 12);
  if (user) {
    user.password = passwordHash;
    await user.save();
  } else {
    user = await User.create({
      email,
      name,
      role,
      college,
      department,
      yearOfStudy,
      password: passwordHash
    });
    counts.Users = (counts.Users || 0) + 1;
  }
  return { user, password };
}

async function seedDemoData() {
  await mongoose.connect(demoDatabaseUri, { serverSelectionTimeoutMS: 5000 });
  if (!["127.0.0.1", "localhost"].includes(mongoose.connection.host)) {
    throw new Error("Demo seeding is restricted to local MongoDB.");
  }

  const [student, faculty] = await Promise.all([
    ensureUser({
      email: "demo.student@campusloop.test",
      name: "Maya Raman",
      role: "student",
      department: "Computer Science",
      yearOfStudy: "2nd year"
    }),
    ensureUser({
      email: "demo.faculty@campusloop.test",
      name: "Arun Kumar",
      role: "faculty",
      department: "Information Technology"
    })
  ]);
  const studentId = student.user._id;
  const facultyId = faculty.user._id;
  const now = new Date();
  const postText = "[Demo] Sharing our team's notes from the campus innovation meetup.";
  const post = await ensureRecord("Posts", models.Post, { author: studentId, content: postText }, {
    author: studentId,
    content: postText,
    category: "Technology",
    department: "Computer Science",
    likes: [facultyId],
    comments: [{
      author: facultyId,
      text: "Great work. Please share the project notes with your club.",
      replies: [{ author: studentId, text: "Will do. Thanks!", createdAt: now }]
    }]
  });

  const announcementTitles = [
    "[Demo] Library extended hours this week",
    "[Demo] Student project showcase registration is open"
  ];
  await ensureRecord("Announcements", models.Announcement, { title: announcementTitles[0] }, {
    author: facultyId,
    title: announcementTitles[0],
    content: "The central library will remain open until 9 PM this week. Please carry your campus ID.",
    department: "CAMPUS WIDE",
    pinned: true,
    expiresAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000)
  });
  await ensureRecord("Announcements", models.Announcement, { title: announcementTitles[1] }, {
    author: facultyId,
    title: announcementTitles[1],
    content: "Present your prototypes and research at the student project showcase. Sign up with your department coordinator.",
    department: "Engineering",
    pinned: false,
    expiresAt: new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000)
  });

  const eventSpecs = [
    {
      title: "[Demo] Chennai Campus Hack Day",
      description: "A friendly one-day hackathon for student teams. Bring a laptop and an idea.",
      category: "Hackathons",
      daysFromNow: 5,
      venue: "Innovation Lab, Chennai Campus",
      author: facultyId,
      participant: studentId
    },
    {
      title: "[Demo] Inter-College Cultural Evening",
      description: "An evening of music, dance, and performances from colleges across the city.",
      category: "Cultural",
      daysFromNow: 12,
      venue: "Main Auditorium",
      author: studentId,
      participant: facultyId
    }
  ];
  const seededEvents = [];
  for (const spec of eventSpecs) {
    const date = new Date(now.getTime() + spec.daysFromNow * 24 * 60 * 60 * 1000);
    const registrationDeadline = new Date(date.getTime() - 24 * 60 * 60 * 1000);
    const event = await ensureRecord("Events", models.Event, { title: spec.title }, {
      author: spec.author,
      title: spec.title,
      description: spec.description,
      category: spec.category,
      date,
      time: "10:00 AM",
      venue: spec.venue,
      registrationDeadline,
      maxParticipants: 80,
      status: "upcoming"
    });
    await models.Event.updateOne({ _id: event._id }, { $addToSet: { participants: spec.participant } });
    await ensureRecord("Event registrations", models.EventRegistration, {
      event: event._id,
      user: spec.participant
    }, { event: event._id, user: spec.participant });
    seededEvents.push(event);
  }

  const clubSpecs = [
    {
      name: "[Demo] Campus Coders",
      description: "A community for building apps, learning new tools, and sharing project ideas.",
      department: "Computer Science",
      createdBy: studentId
    },
    {
      name: "[Demo] Green Campus Collective",
      description: "Students working together on practical sustainability projects around campus.",
      department: "Campus wide",
      createdBy: facultyId
    }
  ];
  const clubs = [];
  for (const spec of clubSpecs) {
    const club = await ensureRecord("Clubs", models.Club, {
      name: spec.name,
      createdBy: spec.createdBy
    }, {
      ...spec,
      members: [studentId, facultyId],
      announcements: [{
        author: spec.createdBy,
        title: "Welcome to the demo community",
        content: "Introduce yourself and share what you would like to build this semester."
      }]
    });
    await models.Club.updateOne({ _id: club._id }, { $addToSet: { members: { $each: [studentId, facultyId] } } });
    for (const userId of [studentId, facultyId]) {
      await ensureRecord("Club memberships", models.ClubMembership, {
        club: club._id,
        user: userId
      }, { club: club._id, user: userId });
    }
    clubs.push(club);
  }

  const discussionTexts = [
    "What should we build for the next campus demo?",
    "Share one small sustainability improvement we can try this month."
  ];
  for (let index = 0; index < clubs.length; index += 1) {
    await ensureRecord("Club discussions", models.ClubDiscussion, {
      club: clubs[index]._id,
      author: studentId,
      text: discussionTexts[index]
    }, {
      club: clubs[index]._id,
      author: studentId,
      text: discussionTexts[index],
      replies: [{ author: facultyId, text: "Add your ideas here and we can plan together." }]
    });
    const clubEventTitle = index === 0 ? "[Demo] Weekend coding circle" : "[Demo] Campus garden planning";
    await ensureRecord("Club events", models.ClubEvent, {
      club: clubs[index]._id,
      title: clubEventTitle
    }, {
      club: clubs[index]._id,
      createdBy: clubs[index].createdBy,
      title: clubEventTitle,
      description: "A casual community meetup for students and faculty.",
      date: new Date(now.getTime() + (7 + index * 3) * 24 * 60 * 60 * 1000),
      venue: index === 0 ? "Computer Lab 2" : "North Campus Garden",
      participants: [studentId, facultyId]
    });
  }

  const materialSpecs = [
    {
      title: "[Demo] Python project notes",
      subject: "Programming",
      type: "Notes",
      fileUrl: "/example-materials/python-project-notes.pdf"
    },
    {
      title: "[Demo] Circuit analysis practice",
      subject: "Electrical Engineering",
      type: "Question Paper",
      fileUrl: "/example-materials/circuit-analysis-practice.pdf"
    }
  ];
  for (const material of materialSpecs) {
    await ensureRecord("Study materials", models.StudyMaterial, {
      title: material.title,
      uploadedBy: facultyId
    }, { ...material, uploadedBy: facultyId, department: "Engineering", semester: "2" });
  }

  const lostFoundSpecs = [
    { title: "[Demo] Blue water bottle", kind: "found", location: "Library, second floor" },
    { title: "[Demo] Student ID card", kind: "lost", location: "Near the main auditorium" }
  ];
  for (const item of lostFoundSpecs) {
    await ensureRecord("Lost and found", models.LostFound, {
      title: item.title,
      author: studentId
    }, {
      ...item,
      author: studentId,
      description: "Demo listing. Please contact the owner through the campus community.",
      date: now,
      status: "open"
    });
  }

  const productSpecs = [
    { title: "[Demo] Data structures textbook", category: "Books", price: 250 },
    { title: "[Demo] USB-C adapter", category: "Electronics", price: 180 }
  ];
  for (const item of productSpecs) {
    await ensureRecord("Marketplace listings", models.MarketplaceProduct, {
      title: item.title,
      seller: studentId
    }, {
      ...item,
      seller: studentId,
      description: "Demo listing for testing the campus marketplace.",
      status: "available"
    });
  }

  const notificationSpecs = [
    { recipient: studentId, actor: facultyId, type: "announcement", message: "New demo campus announcement", link: "/announcements" },
    { recipient: studentId, actor: facultyId, type: "club-update", message: "Your demo club has a new discussion", link: "/clubs" }
  ];
  for (const notification of notificationSpecs) {
    await ensureRecord("Notifications", models.Notification, notification, notification);
  }

  await ensureRecord("Reports", models.Report, {
    reporter: studentId,
    targetType: "Post",
    targetId: String(post._id)
  }, {
    reporter: studentId,
    targetType: "Post",
    targetId: String(post._id),
    reason: "Demo report for testing the moderation workflow.",
    status: "open"
  });

  const conversation = await ensureRecord("Conversations", models.Conversation, {
    participants: [studentId, facultyId]
  }, { participants: [studentId, facultyId] });
  const messages = [
    { sender: studentId, text: "Hi, I shared the project notes in our demo club." },
    { sender: facultyId, text: "Thanks! I will review them before the showcase." }
  ];
  let lastMessage;
  for (const message of messages) {
    lastMessage = await ensureRecord("Messages", models.Message, {
      conversation: conversation._id,
      sender: message.sender,
      text: message.text
    }, { conversation: conversation._id, ...message });
  }
  await models.Conversation.updateOne({ _id: conversation._id }, { $set: { lastMessage: lastMessage._id } });

  console.log("Seeded local database: campusloop_demo");
  console.log("Demo data:", JSON.stringify(counts, null, 2));
  for (const account of [student, faculty]) {
    console.log(`Demo ${account.user.role} login: ${account.user.email} / ${account.password}`);
  }
  console.log(`Upcoming event registrations: ${seededEvents.length}`);
}

try {
  await seedDemoData();
} catch (error) {
  console.error("Could not seed demo data:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}