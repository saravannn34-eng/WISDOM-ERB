import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { promises as fsPromises } from 'fs';
import session from 'express-session';
import multer from 'multer';

dotenv.config();

// Lightweight type augmentations: add `session` and `file` to Express Request
declare global {
  namespace Express {
    interface Request {
      // session is provided by express-session at runtime; keep a minimal shape here
      session?: { studentId?: string; isAdmin?: boolean; adminUser?: { username: string; name: string; };[key: string]: any };
      file?: import('multer').File;
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session middleware (in-memory store for demo)
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'wisdom_demo_secret',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8 },
  })
);

// File upload setup
const uploadsDir = path.join(process.cwd(), 'data', 'uploads');
const storage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    await fsPromises.mkdir(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`;
    cb(null, safeName);
  },
});
const upload = multer({ storage });

// Serve uploaded files
app.use('/uploads', express.static(uploadsDir));

// Initialize Gemini AI Client lazily or safely
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// In-memory data store for admissions and receipts (transient session/demo storage)
interface AdmissionApplication {
  id: string;
  studentName: string;
  dob: string;
  gender: string;
  grade: string;
  fatherName: string;
  motherName: string;
  phone: string;
  email: string;
  address: string;
  previousSchool?: string;
  submittedAt: string;
  status: 'Pending Review' | 'Accepted' | 'Interview Scheduled';
}

interface FeeReceipt {
  receiptNo: string;
  studentName: string;
  studentId: string;
  grade: string;
  term: string;
  amount: number;
  paymentMethod: string;
  transactionRef: string;
  date: string;
  status: 'VERIFIED' | 'PENDING_VERIFICATION';
}

const admissionsDb: AdmissionApplication[] = [
  {
    id: 'ADM-ESSUR-2026-101',
    studentName: 'K. Ananya',
    dob: '2021-04-12',
    gender: 'Female',
    grade: 'LKG',
    fatherName: 'Karthik Raja',
    motherName: 'Deepa K',
    phone: '9876543210',
    email: 'karthik@example.com',
    address: 'Main Road, Essur - 603301',
    submittedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    status: 'Interview Scheduled',
  },
];

const receiptsDb: FeeReceipt[] = [
  {
    receiptNo: 'WNS-RCP-2026-8801',
    studentName: 'R. Kavin',
    studentId: 'WNS-2026-01',
    grade: 'Class 3',
    term: 'Term 1 Fee',
    amount: 4500,
    paymentMethod: 'UPI (GPay)',
    transactionRef: 'UPI-382910482910',
    date: new Date(Date.now() - 86400000 * 2).toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  },
  {
    receiptNo: 'WNS-RCP-2026-8802',
    studentName: 'R. Kavin',
    studentId: 'WNS-2026-01',
    grade: 'Class 3',
    term: 'Book Set & Notebooks',
    amount: 1500,
    paymentMethod: 'UPI (PhonePe)',
    transactionRef: 'UPI-948201948201',
    date: new Date(Date.now() - 86400000 * 25).toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  },
  {
    receiptNo: 'WNS-RCP-2026-8803',
    studentName: 'S. Priyanka',
    studentId: 'WNS-2026-02',
    grade: 'LKG',
    term: 'Term 1 Fee',
    amount: 3500,
    paymentMethod: 'UPI (GPay)',
    transactionRef: 'UPI-552019482910',
    date: new Date(Date.now() - 86400000 * 5).toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  },
  {
    receiptNo: 'WNS-RCP-2026-8804',
    studentName: 'M. Yogesh',
    studentId: 'WNS-2026-03',
    grade: 'Class 5',
    term: 'Term 1 Fee',
    amount: 5000,
    paymentMethod: 'UPI (Paytm)',
    transactionRef: 'UPI-882019481102',
    date: new Date(Date.now() - 86400000 * 12).toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  },
  {
    receiptNo: 'WNS-RCP-2026-8805',
    studentName: 'M. Yogesh',
    studentId: 'WNS-2026-03',
    grade: 'Class 5',
    term: 'Uniform & Accessories',
    amount: 1800,
    paymentMethod: 'UPI (GPay)',
    transactionRef: 'UPI-771920394810',
    date: new Date(Date.now() - 86400000 * 30).toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  },
  {
    receiptNo: 'WNS-RCP-2026-8806',
    studentName: 'K. Ananya',
    studentId: 'WNS-2026-04',
    grade: 'LKG',
    term: 'Term 1 Fee',
    amount: 3500,
    paymentMethod: 'UPI (BHIM)',
    transactionRef: 'UPI-481920391820',
    date: new Date(Date.now() - 86400000 * 1).toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  },
];

// Sample student profiles for parent portal lookup
const studentProfiles: Record<string, any> = {
  'WNS-2026-01': {
    id: 'WNS-2026-01',
    name: 'R. Kavin',
    grade: 'Class 3 - A',
    rollNo: '01',
    phone: '9876543210',
    dob: '2018-06-15',
    fatherName: 'R. Saravanan',
    motherName: 'S. Sundari',
    classTeacher: 'Mrs. M. Lakshmi, M.Sc., B.Ed.',
    attendancePercentage: 96.5,
    totalDays: 85,
    presentDays: 82,
    bloodGroup: 'O+',
    feeStatus: 'Paid for Term 1',
    term1Marks: [
      { subject: 'Tamil', mark: 92, max: 100, grade: 'A+' },
      { subject: 'English', mark: 88, max: 100, grade: 'A' },
      { subject: 'Mathematics', mark: 95, max: 100, grade: 'A+' },
      { subject: 'Science', mark: 90, max: 100, grade: 'A+' },
      { subject: 'Social Studies', mark: 86, max: 100, grade: 'A' },
      { subject: 'Computer Literacy', mark: 98, max: 100, grade: 'A+' },
    ],
    homework: [
      { id: 'hw-1', subject: 'Mathematics', title: 'Exercise 3.2 Multiplication tables 6 to 9', dueDate: 'Tomorrow', status: 'Pending' },
      { id: 'hw-2', subject: 'Tamil', title: 'Thirukkural memorization & write 2 times', dueDate: 'Completed', status: 'Submitted' },
      { id: 'hw-3', subject: 'English', title: 'Read Chapter 4 story & answer Q1 to Q5', dueDate: '23 Jul 2026', status: 'Pending' },
    ],
    teacherNotes: 'Kavin is bright, observant, and participates enthusiastically in class activities and math quizzes!',
  },
  'WNS-2026-02': {
    id: 'WNS-2026-02',
    name: 'S. Priyanka',
    grade: 'LKG - Blossom',
    rollNo: '14',
    phone: '9876543211',
    dob: '2021-04-10',
    fatherName: 'S. Sundaram',
    motherName: 'S. Kavitha',
    classTeacher: 'Mrs. V. Radha, B.A., D.T.Ed.',
    attendancePercentage: 98.0,
    totalDays: 85,
    presentDays: 83,
    bloodGroup: 'B+',
    feeStatus: 'Paid for Annual Term',
    term1Marks: [
      { subject: 'English Alphabets & Phonics', mark: 98, max: 100, grade: 'A+' },
      { subject: 'Tamil Rhymes & Vowels', mark: 95, max: 100, grade: 'A+' },
      { subject: 'Number Counting (1-50)', mark: 96, max: 100, grade: 'A+' },
      { subject: 'Drawing & Coloring', mark: 100, max: 100, grade: 'A+' },
      { subject: 'Good Habits & Rhymes', mark: 94, max: 100, grade: 'A+' },
    ],
    homework: [
      { id: 'hw-10', subject: 'Drawing', title: 'Color the Mango and Sun worksheet', dueDate: 'Tomorrow', status: 'Pending' },
      { id: 'hw-11', subject: 'Phonics', title: 'Practice A to Z phonetic songs', dueDate: 'Completed', status: 'Submitted' },
    ],
    teacherNotes: 'Priyanka loves storytelling and rhymes! Excellent rhythm and social interaction.',
  },
  'WNS-2026-03': {
    id: 'WNS-2026-03',
    name: 'M. Yogesh',
    grade: 'Class 5 - A',
    rollNo: '22',
    phone: '9876543212',
    dob: '2016-08-20',
    fatherName: 'M. Manikandan',
    motherName: 'M. Selvi',
    classTeacher: 'Mr. P. Ramesh, M.A., B.Ed.',
    attendancePercentage: 94.2,
    totalDays: 85,
    presentDays: 80,
    bloodGroup: 'A1+',
    feeStatus: 'Term 2 Fee Due',
    term1Marks: [
      { subject: 'Tamil', mark: 85, max: 100, grade: 'A' },
      { subject: 'English', mark: 91, max: 100, grade: 'A+' },
      { subject: 'Mathematics', mark: 89, max: 100, grade: 'A' },
      { subject: 'Science', mark: 94, max: 100, grade: 'A+' },
      { subject: 'Social Science', mark: 88, max: 100, grade: 'A' },
      { subject: 'Computer Applications', mark: 96, max: 100, grade: 'A+' },
    ],
    homework: [
      { id: 'hw-20', subject: 'Science', title: 'Draw and label parts of a Plant Cell', dueDate: '24 Jul 2026', status: 'Pending' },
      { id: 'hw-21', subject: 'Mathematics', title: 'Fractions & Decimals Worksheet 5', dueDate: 'Tomorrow', status: 'Pending' },
    ],
    teacherNotes: 'Yogesh is showing high leadership in computer lab sessions and sports activities!',
  },
};

// API Routes

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    schoolName: 'Wisdom Nursery and Primary School',
    location: 'Essur - 603301',
    motto: 'Learn Today, Lead Tomorrow.',
    admin: 'R. SARAVANAN',
  });
});

// Student Portal Login API (By Phone & DOB OR Student ID)
app.post('/api/student/login', (req, res) => {
  const { phone, dob, studentId } = req.body || {};

  // If studentId provided
  if (studentId) {
    const cleanId = String(studentId).trim().toUpperCase();
    const found = studentProfiles[cleanId];
    if (found) {
      if (req.session) req.session.studentId = cleanId;
      res.json({ success: true, student: found });
      return;
    }
  }

  // If Phone + DOB provided
  if (phone) {
    const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
    const cleanDob = String(dob || '').trim();

    const matched = Object.values(studentProfiles).find((st: any) => {
      const stPhone = String(st.phone || '').replace(/\D/g, '').slice(-10);
      const phoneMatch = stPhone === cleanPhone || stPhone.endsWith(cleanPhone) || cleanPhone.endsWith(stPhone);
      const dobMatch = !cleanDob || st.dob === cleanDob || st.dob?.replace(/-/g, '') === cleanDob.replace(/-/g, '');
      return phoneMatch && dobMatch;
    });

    if (matched) {
      // set session for parent
      if (req.session) req.session.studentId = matched.id;
      res.json({ success: true, student: matched });
      return;
    }
  }

  res.status(401).json({
    success: false,
    message: 'No student found matching the provided details. Try Mobile: 9876543210 & DOB: 2018-06-15, or Student ID: WNS-2026-01',
  });
});

// Parent logout
app.post('/api/student/logout', (req, res) => {
  if (req.session) req.session.destroy(() => { });
  res.json({ success: true, message: 'Logged out' });
});

// Return current logged-in student (if any)
app.get('/api/student/me', (req, res) => {
  const sid = req.session?.studentId;
  if (sid && studentProfiles[sid]) {
    res.json({ success: true, student: studentProfiles[sid] });
  } else {
    res.json({ success: false, student: null });
  }
});

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (req.session?.isAdmin) {
    return next();
  }
  res.status(401).json({ success: false, message: 'Admin authentication required.' });
}

// Admin Login API (Password: WISDOM2002, Username: WISDOM)
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  const cleanUsername = String(username || '').trim().toUpperCase();
  const cleanPassword = String(password || '').trim();

  // Accept username WISDOM and password WISDOM2002
  if ((cleanUsername === 'WISDOM' || !cleanUsername) && cleanPassword === 'WISDOM2002') {
    if (req.session) {
      req.session.isAdmin = true;
      req.session.adminUser = {
        username: 'WISDOM',
        name: 'R. SARAVANAN',
      };
    }
    res.json({
      success: true,
      admin: {
        username: 'WISDOM',
        name: 'R. SARAVANAN',
        role: 'School Administrator',
        school: 'Wisdom Nursery and Primary School, Essur - 603301',
      },
      message: 'Admin Authentication Successful!',
    });
  } else {
    res.status(401).json({
      success: false,
      message: 'Invalid Admin Credentials! Username is "WISDOM" and Password is "WISDOM2002".',
    });
  }
});

app.post('/api/admin/logout', (req, res) => {
  if (req.session) {
    req.session.destroy(() => {
      res.json({ success: true, message: 'Admin logged out.' });
    });
  } else {
    res.json({ success: true, message: 'Admin logged out.' });
  }
});

app.get('/api/admin/me', (req, res) => {
  if (req.session?.isAdmin && req.session.adminUser) {
    res.json({ success: true, admin: req.session.adminUser });
  } else {
    res.json({ success: false, admin: null });
  }
});

// Admin Dashboard Data Fetch API
app.get('/api/admin/data', requireAdmin, (req, res) => {
  res.json({
    success: true,
    stats: {
      totalAdmissions: admissionsDb.length,
      totalFeeReceipts: receiptsDb.length,
      totalStudents: Object.keys(studentProfiles).length,
      totalThreads: threadsDb.length,
      schoolName: 'Wisdom Nursery and Primary School, Essur - 603301',
    },
    admissions: admissionsDb,
    receipts: receiptsDb,
    students: Object.values(studentProfiles),
    threads: threadsDb,
  });
});

app.post('/api/admin/threads/:id/reply', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { content } = req.body || {};
  if (!content || !content.trim()) {
    res.status(400).json({ success: false, message: 'Reply content is required.' });
    return;
  }

  const thread = threadsDb.find((t) => t.id === id);
  if (!thread) {
    res.status(404).json({ success: false, message: 'Thread not found.' });
    return;
  }

  const now = new Date();
  const timeStr = `Today, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const newMsg: MessageReplyMini = {
    id: `msg-${Date.now()}`,
    sender: 'teacher',
    senderName: thread.recipientName,
    senderRole: thread.recipientRole,
    content: String(content).trim(),
    timestamp: timeStr,
  };

  thread.messages.push(newMsg);
  thread.updatedAt = timeStr;
  thread.status = 'Replied';

  await saveThreadsToDisk();
  res.json({ success: true, thread });
});

app.post('/api/admin/threads/:id/resolve', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const thread = threadsDb.find((t) => t.id === id);
  if (!thread) {
    res.status(404).json({ success: false, message: 'Thread not found.' });
    return;
  }

  thread.status = 'Resolved';
  thread.updatedAt = `Today, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  await saveThreadsToDisk();

  res.json({ success: true, thread });
});

// In-memory fee reminders log
interface FeeReminderLog {
  id: string;
  studentId: string;
  studentName: string;
  parentPhone: string;
  term: string;
  amount: number;
  channel: 'whatsapp' | 'sms' | 'email' | 'push';
  sentAt: string;
  status: 'DELIVERED' | 'SENT';
  messageText: string;
}

const feeRemindersDb: FeeReminderLog[] = [
  {
    id: 'REM-2026-901',
    studentId: 'WNS-2026-01',
    studentName: 'R. Kavin',
    parentPhone: '9876543210',
    term: 'Term 2 Tuition Fee',
    amount: 3500,
    channel: 'push',
    sentAt: new Date(Date.now() - 3600000 * 24 * 2).toLocaleString('en-IN'),
    status: 'DELIVERED',
    messageText: '🔔 [Push Notification] Gentle Fee Reminder: Term 2 Fee ₹3,500 for R. Kavin is due in 3 days (15-Aug-2026). Tap to pay via GPay/PhonePe.',
  },
];

// Send Automated Fee Payment Reminder API
app.post('/api/student/fee-reminders/send', (req, res) => {
  const { studentId, studentName, parentPhone, channel, term, amount } = req.body || {};

  const cleanPhone = String(parentPhone || '9876543210').replace(/\D/g, '');
  const validChannels = ['whatsapp', 'sms', 'email', 'push'];
  const chosenChannel: 'whatsapp' | 'sms' | 'email' | 'push' = validChannels.includes(channel) ? channel : 'push';
  const feeTerm = term || 'Term 2 Tuition Fee';
  const feeAmount = Number(amount) || 3500;
  const name = studentName || 'Student';

  let messageText = '';
  if (chosenChannel === 'push') {
    messageText = `🔔 [Wisdom School Push Alert] Gentle Fee Reminder: ${feeTerm} ₹${feeAmount.toLocaleString('en-IN')} for ${name} is due in 3 days (15-Aug-2026). Click to pay instantly via UPI.`;
  } else if (chosenChannel === 'whatsapp') {
    messageText = `🔔 [Wisdom Nursery & Primary School, Essur]\nAutomated Fee Payment Reminder for ${name} (${feeTerm}).\n\nFee Amount: ₹${feeAmount.toLocaleString('en-IN')}\nDue Date: 15-Aug-2026\nSchool UPI ID: rsaravanan102002-1@okhdfcbank\n\nClick to Pay Instant UPI: https://wisdomessur.edu.in/fees?studentId=${studentId || 'WNS-2026-01'}\n\nHelpdesk: +91 9176593129`;
  } else {
    messageText = `WNS ESSUR: Fee Reminder for ${name}. ${feeTerm} ₹${feeAmount} due in 3 days (15-Aug-2026). Pay online: https://wisdomessur.edu.in/fees or school office. Ph: 9176593129`;
  }

  const newLog: FeeReminderLog = {
    id: `REM-${Date.now().toString().slice(-6)}`,
    studentId: studentId || 'WNS-2026-01',
    studentName: name,
    parentPhone: cleanPhone,
    term: feeTerm,
    amount: feeAmount,
    channel: chosenChannel,
    sentAt: new Date().toLocaleString('en-IN'),
    status: 'DELIVERED',
    messageText,
  };

  feeRemindersDb.unshift(newLog);

  res.json({
    success: true,
    message: `Automated ${chosenChannel.toUpperCase()} Fee Reminder dispatched successfully`,
    reminder: newLog,
  });
});

// Fetch Fee Reminders History API
app.get('/api/student/fee-reminders/:studentId', (req, res) => {
  const { studentId } = req.params;
  const history = feeRemindersDb.filter((r) => !studentId || r.studentId === studentId || studentId === 'all');
  res.json({
    success: true,
    history,
    upcomingSchedules: [
      {
        term: 'Term 2 Tuition & Activity Fee',
        grade: 'Class 3-A',
        dueDate: '15 August 2026',
        amount: 3500,
        status: 'UPCOMING_DUE',
        autoReminderSchedule: ['7 Days Prior (08-Aug-2026)', '3 Days Prior (12-Aug-2026)', 'On Due Date (15-Aug-2026)'],
      },
      {
        term: 'School Van Transport Fee (Term 2)',
        grade: 'Route 2 - Essur/Cheyyur',
        dueDate: '10 August 2026',
        amount: 1200,
        status: 'UPCOMING_DUE',
        autoReminderSchedule: ['5 Days Prior (05-Aug-2026)', 'On Due Date (10-Aug-2026)'],
      },
    ],
  });
});

// Update Admission Status API (Admin)
app.post('/api/admin/admission/status', requireAdmin, (req, res) => {
  const { id, status } = req.body;
  const target = admissionsDb.find((a) => a.id === id);
  if (target) {
    target.status = status;
    res.json({ success: true, message: `Admission ${id} status updated to "${status}"`, application: target });
  } else {
    res.status(404).json({ success: false, message: 'Admission application not found' });
  }
});

// Admissions Submission API
app.post('/api/admissions', (req, res) => {
  const { studentName, dob, gender, grade, fatherName, motherName, phone, email, address, previousSchool } = req.body;

  if (!studentName || !grade || !phone || !fatherName) {
    res.status(400).json({ success: false, message: 'Please complete all required fields (Student Name, Grade, Father Name, Mobile Number).' });
    return;
  }

  const newApp: AdmissionApplication = {
    id: `ADM-ESSUR-2026-${Math.floor(100 + Math.random() * 900)}`,
    studentName,
    dob: dob || 'N/A',
    gender: gender || 'Unspecified',
    grade,
    fatherName,
    motherName: motherName || 'N/A',
    phone,
    email: email || 'N/A',
    address: address || 'Essur - 603301',
    previousSchool: previousSchool || 'None',
    submittedAt: new Date().toISOString(),
    status: 'Pending Review',
  };

  admissionsDb.unshift(newApp);

  res.json({
    success: true,
    message: 'Admission Application Submitted Successfully!',
    application: newApp,
  });
});

// Get List of Admissions (for demo tracking)
app.get('/api/admissions', (req, res) => {
  res.json({ success: true, count: admissionsDb.length, applications: admissionsDb });
});

// Submit Online Fee Payment & Generate Receipt API
app.post('/api/fees/pay', (req, res) => {
  const { studentName, studentId, grade, term, amount, paymentMethod, transactionRef } = req.body;

  if (!studentName || !amount) {
    res.status(400).json({ success: false, message: 'Student Name and Fee Amount are required.' });
    return;
  }

  const newReceipt: FeeReceipt = {
    receiptNo: `WNS-RCP-2026-${Math.floor(1000 + Math.random() * 9000)}`,
    studentName,
    studentId: studentId || 'WNS-GUEST',
    grade: grade || 'General',
    term: term || 'Tuition Fee',
    amount: Number(amount),
    paymentMethod: paymentMethod || 'UPI Transfer',
    transactionRef: transactionRef || `UPI-${Date.now().toString().slice(-8)}`,
    date: new Date().toLocaleDateString('en-IN'),
    status: 'VERIFIED',
  };

  receiptsDb.unshift(newReceipt);

  res.json({
    success: true,
    message: 'Fee Payment Registered & Official Receipt Generated!',
    receipt: newReceipt,
  });
});

// Get Receipts
app.get('/api/fees/receipts', (req, res) => {
  res.json({ success: true, receipts: receiptsDb });
});

// AI Chatbot endpoint for parents/students
app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message) {
      res.status(400).json({ success: false, error: 'Message text is required' });
      return;
    }

    const aiClient = getGeminiClient();
    if (!aiClient) {
      // Fallback friendly reply if API key is not configured yet
      res.json({
        success: true,
        reply: `Welcome to Wisdom Nursery and Primary School, Essur! 🏫\n\nAdministrator: R. Saravanan\nPhone/WhatsApp: +91 9176593129\nEmail: wisdomrs.tamil@gmail.com\n\nFor admissions, fees payment via GPay (UPI: rsaravanan102002-1@okhdfcbank), or school visits, please call us directly or submit your inquiry online!`,
      });
      return;
    }

    const systemInstruction = `You are "Wisdom AI Assistant", the official AI virtual counselor for Wisdom Nursery and Primary School located in Essur - 603301, Tamil Nadu, India.
Key Information:
- School Name: Wisdom Nursery and Primary School
- Location: Essur - 603301, Kanchipuram / Chengalpattu District, Tamil Nadu.
- Motto: "LEARN TODAY, LEAD TOMORROW."
- School Administrator: R. SARAVANAN
- Contact Mobile / WhatsApp: +91 9176593129
- Contact Email: wisdomrs.tamil@gmail.com
- Official UPI ID for Fee Payment: rsaravanan102002-1@okhdfcbank (Account Holder: R Saravanan)
- Classes Offered: Pre-Nursery, LKG, UKG, Standard 1, Standard 2, Standard 3, Standard 4, Standard 5.
- Curriculum: Tamil Nadu State Samacheer Kalvi (State Board) with strong English medium immersion, Tamil language foundation, Vedic Math, Science experiments, Computer skills, and Value education.
- School Facilities: Well-lit airy classrooms, digital smart learning aids, playground & sports equipment, clean drinking water, activity room, computer lab, safe transport guidance, and regular health checkups.
- Timings: Monday to Friday (8:30 AM to 3:30 PM), Saturday (8:30 AM to 12:30 PM for Primary).
- Admission Process: Simple online registration or school office visit, birth certificate copy, passport size photos, and Aadhaar card copy.
- Response Style: Extremely warm, respectful, polite, encouraging, and informative. Answer in clear English (or Tamil if the user queries in Tamil).`;

    const contents: any[] = [];
    if (history && Array.isArray(history)) {
      for (const msg of history) {
        contents.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.text }],
        });
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: message }],
    });

    const response = await aiClient.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
      },
    });

    const replyText = response.text || 'Thank you for contacting Wisdom Nursery and Primary School, Essur! How else can I assist you?';

    res.json({
      success: true,
      reply: replyText,
    });
  } catch (err: any) {
    console.error('Gemini API Error:', err);
    res.status(500).json({
      success: false,
      error: 'Unable to connect to AI Assistant right now.',
      fallbackReply: 'Wisdom Nursery and Primary School, Essur - 603301. Contact Admin R. Saravanan at +91 9176593129 for quick assistance.',
    });
  }
});

// --- Parent-Teacher Communication In-Memory Store & APIs ---
interface MessageReplyMini {
  id: string;
  sender: 'parent' | 'teacher';
  senderName: string;
  senderRole: string;
  content: string;
  timestamp: string;
  attachment?: { filename: string; originalname: string; mime: string; size: number };
}

interface QueryThreadMini {
  id: string;
  category: string;
  recipientName: string;
  recipientRole: string;
  subject: string;
  priority: 'Normal' | 'Urgent' | 'Important';
  status: 'Open' | 'Replied' | 'Resolved';
  createdAt: string;
  updatedAt: string;
  ownerStudentId?: string;
  messages: MessageReplyMini[];
}

let threadsDb: QueryThreadMini[] = [];

const dataDir = path.join(process.cwd(), 'data');
const threadsFile = path.join(dataDir, 'threads.json');

function inferOwnerStudentId(thread: QueryThreadMini): string | undefined {
  const parentMsg = thread.messages.find((msg) => msg.sender === 'parent' && msg.senderName);
  if (!parentMsg?.senderName) return undefined;
  const namePart = parentMsg.senderName.replace(/\s*\(Parent\)$/i, '').trim();
  const matched = Object.values(studentProfiles).find((profile) => profile.fatherName === namePart || profile.name === namePart);
  return matched?.id;
}

async function loadThreadsFromDisk() {
  try {
    await fsPromises.mkdir(dataDir, { recursive: true });
    const raw = await fsPromises.readFile(threadsFile, 'utf-8').catch(() => null);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        threadsDb = parsed.map((thread: QueryThreadMini) => ({
          ...thread,
          ownerStudentId: thread.ownerStudentId ?? inferOwnerStudentId(thread),
        }));
        return;
      }
    }
  } catch (err) {
    console.warn('Failed to load threads from disk', err);
  }

  // Initialize with sample threads if no file
  threadsDb = [
    {
      id: 'THREAD-101',
      category: 'Academic Progress / Math Doubts',
      recipientName: 'Mrs. V. Srimathi',
      recipientRole: 'Class Teacher & Math Teacher',
      subject: 'Clarification regarding Multiplication Tables homework in Class 3',
      priority: 'Important',
      status: 'Replied',
      createdAt: '25 Jul 2026, 06:30 PM',
      updatedAt: '26 Jul 2026, 09:15 AM',
      ownerStudentId: 'WNS-2026-01',
      messages: [
        {
          id: 'm-1',
          sender: 'parent',
          senderName: 'R. Saravanan (Parent)',
          senderRole: 'Parent',
          content: 'Respected Madam, Kavin was facing a small difficulty with 7 and 8 multiplication tables given on Page 42. Could you kindly review his worksheet tomorrow in class? Thank you.',
          timestamp: '25 Jul 2026, 06:30 PM',
        },
        {
          id: 'm-2',
          sender: 'teacher',
          senderName: 'Mrs. V. Srimathi',
          senderRole: 'Class Teacher',
          content: 'Dear Parent, Vanakkam! Sure, I will personally guide Kavin during the morning practice session tomorrow and provide extra practice flashcards. His overall progress is very promising!',
          timestamp: '26 Jul 2026, 09:15 AM',
        },
      ],
    },
  ];
  await saveThreadsToDisk();
}

async function saveThreadsToDisk() {
  try {
    await fsPromises.mkdir(dataDir, { recursive: true });
    await fsPromises.writeFile(threadsFile, JSON.stringify(threadsDb, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to save threads to disk', err);
  }
}

// Load persisted threads on startup
loadThreadsFromDisk().catch((err) => console.warn('loadThreadsFromDisk error', err));

// Get all threads (with optional status filter)
app.get('/api/threads', (req, res) => {
  const { status, q } = req.query as any;
  const sid = req.session?.studentId;
  if (!sid) {
    res.json({ success: true, threads: [] });
    return;
  }

  let result = threadsDb.filter((t) => t.ownerStudentId === sid);
  if (status && status !== 'All') {
    result = result.filter((t) => t.status === status);
  }
  if (q) {
    const qLower = String(q).toLowerCase();
    result = result.filter((t) => t.subject.toLowerCase().includes(qLower) || t.category.toLowerCase().includes(qLower) || t.recipientName.toLowerCase().includes(qLower));
  }
  res.json({ success: true, threads: result });
});

// Create a new thread
app.post('/api/threads', upload.single('attachment'), async (req, res) => {
  const { category, recipientName, recipientRole, subject, priority, message } = req.body || {};
  const studentId = req.session?.studentId;
  if (!studentId) {
    res.status(401).json({ success: false, message: 'Parent login required to submit a query.' });
    return;
  }
  if (!subject || !message) {
    res.status(400).json({ success: false, message: 'Subject and Message are required' });
    return;
  }
  const now = new Date();
  const timeStr = `Today, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const newThread: QueryThreadMini = {
    id: `THREAD-${Math.floor(100 + Math.random() * 900)}`,
    category: category || 'General Inquiry / Other',
    recipientName: recipientName || 'Class Teacher',
    recipientRole: recipientRole || 'Teacher',
    subject,
    priority: priority || 'Normal',
    status: 'Open',
    createdAt: timeStr,
    updatedAt: timeStr,
    ownerStudentId: req.session?.studentId,
    messages: [
      { id: `msg-${Date.now()}`, sender: 'parent', senderName: req.session?.studentId ? (studentProfiles[req.session.studentId]?.fatherName || 'Parent') : 'Parent', senderRole: 'Parent', content: message, timestamp: timeStr, attachment: req.file ? { filename: req.file.filename, originalname: req.file.originalname, mime: req.file.mimetype, size: req.file.size } : undefined },
    ],
  };
  threadsDb.unshift(newThread);
  await saveThreadsToDisk();
  res.json({ success: true, thread: newThread });
});

// Post a reply to a thread
app.post('/api/threads/:id/reply', upload.single('attachment'), async (req, res) => {
  const { id } = req.params;
  const { sender = 'parent', content } = req.body || {};
  const studentId = req.session?.studentId;
  if (!studentId) {
    res.status(401).json({ success: false, message: 'Parent login required to post a reply.' });
    return;
  }

  const thread = threadsDb.find((t) => t.id === id);
  if (!thread) {
    res.status(404).json({ success: false, message: 'Thread not found' });
    return;
  }
  if (sender === 'parent' && thread.ownerStudentId && thread.ownerStudentId !== studentId) {
    res.status(403).json({ success: false, message: 'Cannot reply to another student thread.' });
    return;
  }
  if (!content) {
    res.status(400).json({ success: false, message: 'Reply content required' });
    return;
  }
  const now = new Date();
  const timeStr = `Today, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const newMsg: MessageReplyMini = { id: `msg-${Date.now()}`, sender, senderName: sender === 'teacher' ? thread.recipientName : (req.session?.studentId ? (studentProfiles[req.session.studentId]?.fatherName || 'Parent') : 'Parent'), senderRole: sender === 'teacher' ? thread.recipientRole : 'Parent', content, timestamp: timeStr, attachment: req.file ? { filename: req.file.filename, originalname: req.file.originalname, mime: req.file.mimetype, size: req.file.size } : undefined };
  thread.messages.push(newMsg);
  thread.updatedAt = timeStr;
  if (sender === 'teacher') thread.status = 'Replied';
  await saveThreadsToDisk();
  res.json({ success: true, thread });
});

// Resolve a thread after the issue has been handled
app.post('/api/threads/:id/resolve', async (req, res) => {
  const { id } = req.params;
  const studentId = req.session?.studentId;
  if (!studentId) {
    res.status(401).json({ success: false, message: 'Parent login required to resolve a thread.' });
    return;
  }

  const thread = threadsDb.find((t) => t.id === id);
  if (!thread) {
    res.status(404).json({ success: false, message: 'Thread not found' });
    return;
  }
  if (thread.ownerStudentId !== studentId) {
    res.status(403).json({ success: false, message: 'Cannot resolve a thread that belongs to another student.' });
    return;
  }

  thread.status = 'Resolved';
  thread.updatedAt = `Today, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  await saveThreadsToDisk();
  res.json({ success: true, thread });
});

// Book PTM (store minimal confirmation)
app.post('/api/ptm/book', (req, res) => {
  const studentId = req.session?.studentId;
  if (!studentId) {
    res.status(401).json({ success: false, message: 'Parent login required to book a PTM meeting.' });
    return;
  }
  const { date, slot, topic } = req.body || {};
  if (!date || !slot) {
    res.status(400).json({ success: false, message: 'Date and slot are required' });
    return;
  }
  res.json({ success: true, confirmation: { studentId, date, slot, topic: topic || 'General Discussion', pass: `PTM-${Date.now().toString().slice(-6)}` } });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wisdom School Server listening on http://localhost:${PORT}`);
  });
}

startServer();
