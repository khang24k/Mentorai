/**
 * Seed Full Database Script for MentorAI (PLMS-AI)
 * Seeds rich, realistic academic data into PostgreSQL (Neon Cloud)
 * and rich conversation history into MongoDB Atlas Cloud (plms_ai_db).
 */

const path = require('path');
const { PrismaClient } = require('../services/academic-task-service/src/generated/client');
const mongoose = require('mongoose');

// Nạp biến môi trường từ .env của ai-assistant-service để tránh lộ thông tin xác thực
require('dotenv').config({ path: path.resolve(__dirname, '../services/ai-assistant-service/.env') });

const prisma = new PrismaClient();
const MONGO_URI = process.env.AI_MONGODB_URI;

if (!MONGO_URI) {
  throw new Error('❌ Không tìm thấy biến môi trường AI_MONGODB_URI trong file .env');
}

async function seedPostgres() {
  console.log('🚀 [PostgreSQL] Bắt đầu khởi tạo dữ liệu học tập vào Neon Cloud...');

  // 1. Kiểm tra User id: 1 (Phan Viết Hiếu)
  const user = await prisma.user.findFirst({
    where: { id: BigInt(1) }
  });

  if (!user) {
    console.error('❌ Không tìm thấy User ID 1 trong database');
    return;
  }

  console.log(`👤 Đang nạp dữ liệu cho sinh viên: ${user.full_name} (${user.email})`);

  // 2. Tạo danh sách các môn học chuyên ngành
  const subjectsData = [
    {
      name: 'Cơ sở Dữ liệu Nâng cao',
      description: 'Tối ưu hóa câu truy vấn, B-Tree Indexing, Transaction Isolation & WAL',
      credit_hours: 3,
      target_grade: 'A',
      color_code: '#0284C7' // Sky blue
    },
    {
      name: 'Hệ thống Phân tán & Cloud',
      description: 'Microservices, RabbitMQ Event Bus, Đồng thuận Raft & CAP Theorem',
      credit_hours: 4,
      target_grade: 'A',
      color_code: '#6366F1' // Indigo
    },
    {
      name: 'An toàn Thông tin & Mật mã',
      description: 'Mã hóa RSA, AES, Hash SHA-256, Chữ ký số điện tử & JWT security',
      credit_hours: 3,
      target_grade: 'B+',
      color_code: '#F59E0B' // Amber
    },
    {
      name: 'Kỹ thuật Phần mềm Chuyên sâu',
      description: 'Quy trình Agile/Scrum, CI/CD Pipeline, Clean Architecture & TDD',
      credit_hours: 3,
      target_grade: 'A',
      color_code: '#10B981' // Emerald
    },
    {
      name: 'Đồ án Chuyên ngành MentorAI',
      description: 'Phát triển hệ thống PLMS-AI hỗ trợ học tập cá nhân hóa đa dịch vụ',
      credit_hours: 4,
      target_grade: 'A',
      color_code: '#8B5CF6' // Purple
    },
    {
      name: 'Tiếng Anh Chuyên ngành CNTT',
      description: 'Technical Writing, Presentation kỹ thuật & tài liệu kiến trúc',
      credit_hours: 2,
      target_grade: 'B+',
      color_code: '#EC4899' // Pink
    }
  ];

  const createdSubjects = [];
  for (const s of subjectsData) {
    const existing = await prisma.subject.findFirst({
      where: { user_id: user.id, name: s.name, deleted_at: null }
    });

    if (existing) {
      createdSubjects.push(existing);
      console.log(`   ℹ️ Môn học đã có sẵn: ${existing.name}`);
    } else {
      const created = await prisma.subject.create({
        data: {
          user_id: user.id,
          name: s.name,
          description: s.description,
          credit_hours: s.credit_hours,
          target_grade: s.target_grade,
          color_code: s.color_code
        }
      });
      createdSubjects.push(created);
      console.log(`   ✅ Đã tạo môn học: ${created.name} (${created.credit_hours} TC)`);
    }
  }

  // 3. Tạo Kế hoạch học tập (StudyPlan)
  let studyPlan = await prisma.studyPlan.findFirst({
    where: { user_id: user.id, title: 'Học kỳ 1 (2026 - 2027)' }
  });

  if (!studyPlan) {
    studyPlan = await prisma.studyPlan.create({
      data: {
        user_id: user.id,
        title: 'Học kỳ 1 (2026 - 2027)',
        description: 'Kế hoạch học tập trọng tâm chuyên ngành Hệ thống Thông tin & AI',
        start_date: new Date('2026-09-01'),
        end_date: new Date('2027-01-15'),
        status: 'active'
      }
    });
    console.log(`   ✅ Đã tạo kế hoạch: ${studyPlan.title}`);

    // Gắn môn học vào kế hoạch
    for (const sub of createdSubjects) {
      await prisma.planSubject.upsert({
        where: {
          plan_id_subject_id: {
            plan_id: studyPlan.id,
            subject_id: sub.id
          }
        },
        update: {},
        create: {
          plan_id: studyPlan.id,
          subject_id: sub.id
        }
      });
    }
  }

  // 4. Tạo danh sách các đầu việc (Tasks) phong phú
  const now = new Date('2026-10-07T08:00:00Z');
  const addHours = (hours) => new Date(now.getTime() + hours * 60 * 60 * 1000);
  const addDays = (days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  const subMap = {};
  createdSubjects.forEach(s => { subMap[s.name] = s.id; });

  const tasksData = [
    {
      title: 'Lab 3: Tối ưu hóa truy vấn PostgreSQL với EXPLAIN ANALYZE',
      description: 'Chạy phân tích chi phí Cost của truy vấn lồng và tạo Composite Index để giảm Seq Scan.',
      subject_id: subMap['Cơ sở Dữ liệu Nâng cao'],
      due_date: addHours(16), // Hôm nay 23:59
      priority: 'high',
      status: 'in_progress'
    },
    {
      title: 'Thiết kế kiến trúc RabbitMQ Topic Exchange cho MentorAI',
      description: 'Định nghĩa exchange plms.events và chuẩn hóa routing key academic.*, ai.*, notification.*.',
      subject_id: subMap['Hệ thống Phân tán & Cloud'],
      due_date: addDays(2),
      priority: 'high',
      status: 'todo'
    },
    {
      title: 'Bài tập thực hành: Khởi tạo cặp khóa RSA và ký số văn bản',
      description: 'Cài đặt thuật toán mã hóa khóa công khai RSA 2048-bit bằng thư viện crypto Node.js.',
      subject_id: subMap['An toàn Thông tin & Mật mã'],
      due_date: addDays(4),
      priority: 'medium',
      status: 'todo'
    },
    {
      title: 'Báo cáo tiến độ Sprint 2: Hoàn thiện Microservices Monorepo',
      description: 'Tổng hợp tài liệu kiến trúc, kết nối Database Neon + MongoDB Atlas và quay video demo.',
      subject_id: subMap['Đồ án Chuyên ngành MentorAI'],
      due_date: addDays(3),
      priority: 'high',
      status: 'in_progress'
    },
    {
      title: 'Chuẩn bị Slide thuyết trình Topic: High Availability in Cloud',
      description: 'Soạn thảo 10 slide bằng Tiếng Anh giới thiệu Multi-Region Deployment và Load Balancing.',
      subject_id: subMap['Tiếng Anh Chuyên ngành CNTT'],
      due_date: addDays(6),
      priority: 'medium',
      status: 'todo'
    },
    {
      title: 'Viết Unit Test cho Auth Service & Token Rotation',
      description: 'Độ phủ test đạt 85% cho các luồng login, register, refresh token và verify JWT.',
      subject_id: subMap['Kỹ thuật Phần mềm Chuyên sâu'],
      due_date: addDays(-1), // Đã hoàn thành hôm qua
      priority: 'medium',
      status: 'completed'
    },
    {
      title: 'Đọc Chapter 4: Thuật toán đồng thuận Raft (Leader Election)',
      description: 'Nắm vững quy tắc bầu chọn Leader, Term và cơ chế Heartbeat giữa các node.',
      subject_id: subMap['Hệ thống Phân tán & Cloud'],
      due_date: addDays(-2),
      priority: 'low',
      status: 'completed'
    },
    {
      title: 'Luyện đề trắc nghiệm an ninh mạng trên Trợ lý MentorAI',
      description: 'Nhờ AI tạo 20 câu hỏi về Tấn công SQL Injection, XSS và phương pháp phòng ngừa.',
      subject_id: subMap['An toàn Thông tin & Mật mã'],
      due_date: addHours(12),
      priority: 'low',
      status: 'todo'
    },
    {
      title: 'Đề cương ôn tập kiểm tra giữa kỳ CSDL Nâng cao',
      description: 'Tổng hợp toàn bộ kiến thức 5 chương đầu: Đại số quan hệ, Chuẩn hóa BCNF và Khôi phục sự cố ARIES.',
      subject_id: subMap['Cơ sở Dữ liệu Nâng cao'],
      due_date: addDays(7),
      priority: 'high',
      status: 'todo'
    },
    {
      title: 'Cài đặt môi trường Docker Compose và Postgres Container',
      description: 'Cấu hình network bridge và mount volume dữ liệu ổn định trên máy phát triển.',
      subject_id: subMap['Kỹ thuật Phần mềm Chuyên sâu'],
      due_date: addDays(-3),
      priority: 'low',
      status: 'completed'
    }
  ];

  for (const t of tasksData) {
    const existing = await prisma.task.findFirst({
      where: { user_id: user.id, title: t.title, deleted_at: null }
    });

    if (!existing) {
      const created = await prisma.task.create({
        data: {
          user_id: user.id,
          subject_id: t.subject_id,
          plan_id: studyPlan.id,
          title: t.title,
          description: t.description,
          due_date: t.due_date,
          priority: t.priority,
          status: t.status
        }
      });
      console.log(`   ✅ Đã tạo nhiệm vụ: "${created.title}" [${created.status.toUpperCase()}]`);
    } else {
      console.log(`   ℹ️ Nhiệm vụ đã có sẵn: "${existing.title}"`);
    }
  }

  // 5. Tạo thông báo (Notifications)
  const notifs = [
    {
      title: 'Cảnh báo hạn chót Lab 3 CSDL',
      content: 'Bài tập Lab 3 Tối ưu hóa truy vấn của bạn sắp hết hạn trong hôm nay lúc 23:59.',
      type: 'DEADLINE_ALERT',
      is_read: false
    },
    {
      title: 'Gợi ý lịch học mới từ MentorAI',
      content: 'Trợ lý AI đã phân rã xong lịch học ôn thi tuần này phù hợp với 4 bài tập còn lại của bạn.',
      type: 'AI_SUGGESTION',
      is_read: false
    },
    {
      title: 'Chào mừng bạn quay lại hệ thống PLMS-AI',
      content: 'Cơ sở dữ liệu đám mây Neon PostgreSQL và MongoDB Atlas đã được kết nối thông suốt!',
      type: 'SYSTEM',
      is_read: true
    }
  ];

  for (const n of notifs) {
    const existing = await prisma.notification.findFirst({
      where: { user_id: user.id, title: n.title }
    });
    if (!existing) {
      await prisma.notification.create({
        data: {
          user_id: user.id,
          title: n.title,
          content: n.content,
          type: n.type,
          is_read: n.is_read
        }
      });
      console.log(`   🔔 Đã tạo thông báo: ${n.title}`);
    }
  }

  console.log('🎉 [PostgreSQL] Hoàn tất nạp dữ liệu cho PostgreSQL Neon Cloud!\n');
}

async function seedMongo() {
  console.log('🚀 [MongoDB Atlas] Bắt đầu khởi tạo dữ liệu hội thoại mẫu vào plms_ai_db...');
  await mongoose.connect(MONGO_URI);

  const db = mongoose.connection.db;
  const collection = db.collection('chat_conversations');

  const userId = 1;

  // Cuộc hội thoại 1: Giải thích kỹ thuật Socrates
  const conv1Title = 'Tìm hiểu B-Tree Index vs Hash Index trong PostgreSQL';
  const existingConv1 = await collection.findOne({ userId, sessionTitle: conv1Title, isDeleted: false });

  if (!existingConv1) {
    await collection.insertOne({
      userId,
      sessionTitle: conv1Title,
      contextType: 'subject',
      contextId: 1,
      totalTokensUsed: 1250,
      isDeleted: false,
      createdAt: new Date('2026-10-06T14:30:00Z'),
      updatedAt: new Date('2026-10-06T14:35:00Z'),
      messages: [
        {
          sender: 'user',
          content: 'Tại sao trong PostgreSQL chỉ mục B-Tree lại được chọn làm mặc định thay vì Hash Index?',
          tokensUsed: 45,
          modelVersion: 'gpt-4o-mini',
          createdAt: new Date('2026-10-06T14:30:10Z')
        },
        {
          sender: 'ai',
          content: `Chào Hiếu! Đây là một câu hỏi rất hay về kiến trúc lưu trữ dữ liệu.\n\nĐể hiểu lý do, trước hết hãy cùng xem xét dạng truy vấn phổ biến nhất trong các ứng dụng:\n\n1. **Khả năng tìm kiếm theo dải (Range Queries):**\n   - **B-Tree:** Cấu trúc cây tự cân bằng và các lá liên kết tuần tự, cho phép xử lý cực nhanh các toán tử so sánh: \`<\`, \`<=\`, \`>\`, \`>=\`, \`BETWEEN\`, cũng như mệnh đề \`ORDER BY\` mà không cần sắp xếp lại.\n   - **Hash Index:** Ánh xạ giá trị trực tiếp qua hàm băm, do đó **chỉ hỗ trợ duy nhất phép so sánh bằng (\`=\`)**.\n\n2. **Độ ổn định và Khả năng tái tạo:**\n   - Trước PostgreSQL 10, Hash Index không được ghi vào Write-Ahead Logging (WAL), dẫn đến nguy cơ lỗi dữ liệu khi hệ thống mất điện đột ngột.\n   - B-Tree luôn có hỗ trợ WAL đầy đủ và an toàn giao dịch ACID tuyệt đối.\n\n👉 **Gợi ý tư duy:** Nếu bạn có một cột \`created_at\` lưu ngày tạo đơn hàng, bạn sẽ chọn loại chỉ mục nào để tìm đơn hàng trong 7 ngày qua?`,
          tokensUsed: 620,
          modelVersion: 'gpt-4o-mini',
          createdAt: new Date('2026-10-06T14:30:25Z')
        },
        {
          sender: 'user',
          content: 'Với cột created_at thì chắc chắn phải là B-Tree rồi vì cần lọc khoảng ngày!',
          tokensUsed: 30,
          modelVersion: 'gpt-4o-mini',
          createdAt: new Date('2026-10-06T14:32:00Z')
        },
        {
          sender: 'ai',
          content: `Chính xác 100%! 🎯\n\nBạn đã nắm rất vững bản chất. B-Tree index chính là lựa chọn tối ưu vì đáp ứng được cả phép so sánh bằng lẫn truy vấn theo khoảng thời gian.\n\nNếu muốn thực hành, bạn có thể tạo thử index và chạy lệnh sau để kiểm tra:\n\`\`\`sql\nEXPLAIN ANALYZE SELECT * FROM orders WHERE created_at >= NOW() - INTERVAL '7 days';\n\`\`\`\nBạn sẽ thấy PostgreSQL sử dụng phương thức **Bitmap Index Scan** hoặc **Index Scan** thay vì quét toàn bộ bảng (Seq Scan)!`,
          tokensUsed: 555,
          modelVersion: 'gpt-4o-mini',
          createdAt: new Date('2026-10-06T14:32:30Z')
        }
      ]
    });
    console.log(`   ✅ Đã tạo cuộc hội thoại mẫu 1: "${conv1Title}"`);
  } else {
    console.log(`   ℹ️ Cuộc hội thoại 1 đã có sẵn.`);
  }

  // Cuộc hội thoại 2: Gợi ý lập lịch học thông minh
  const conv2Title = 'Gợi ý phân bổ lịch ôn thi Tuần 6';
  const existingConv2 = await collection.findOne({ userId, sessionTitle: conv2Title, isDeleted: false });

  if (!existingConv2) {
    await collection.insertOne({
      userId,
      sessionTitle: conv2Title,
      contextType: 'schedule_generation',
      totalTokensUsed: 980,
      isDeleted: false,
      createdAt: new Date('2026-10-07T07:15:00Z'),
      updatedAt: new Date('2026-10-07T07:20:00Z'),
      messages: [
        {
          sender: 'user',
          content: 'Tuần này mình có 2 bài tập gấp là CSDL và Đồ án MentorAI, nhờ bạn lên giúp mình lịch học tập trung với!',
          tokensUsed: 60,
          modelVersion: 'gpt-4o-mini',
          createdAt: new Date('2026-10-07T07:15:10Z')
        },
        {
          sender: 'ai',
          content: `Mình đã phân tích khối lượng công việc và gợi ý bạn phân bổ thời gian học theo phương pháp **Time-Blocking (Ca học 90 - 120 phút)** như sau:\n\n- **Thứ 4 (Chiều 14h - 16h30):** Tập trung 100% làm **Lab 3 CSDL** (Tối ưu EXPLAIN ANALYZE) vì hạn chót đêm nay.\n- **Thứ 5 (Tối 19h - 21h30):** Họp nhóm và chốt kiến trúc Event Broker cho **Đồ án MentorAI**.\n- **Thứ 6 (Sáng 8h30 - 11h):** Viết báo cáo tiến độ Sprint 2 và quay video demo trước kỳ hạn cuối tuần.\n\nBạn có muốn mình tự động lưu các khung giờ này vào Thời khóa biểu tuần không?`,
          tokensUsed: 540,
          modelVersion: 'gpt-4o-mini',
          suggestedSchedule: [
            {
              dayOfWeek: 'Wednesday',
              timeSlot: 'Afternoon',
              subjectName: 'Cơ sở Dữ liệu Nâng cao',
              taskTitle: 'Lab 3: Tối ưu hóa truy vấn PostgreSQL',
              durationMinutes: 150
            },
            {
              dayOfWeek: 'Thursday',
              timeSlot: 'Evening',
              subjectName: 'Đồ án Chuyên ngành MentorAI',
              taskTitle: 'Họp chốt kiến trúc Event Broker',
              durationMinutes: 150
            },
            {
              dayOfWeek: 'Friday',
              timeSlot: 'Morning',
              subjectName: 'Đồ án Chuyên ngành MentorAI',
              taskTitle: 'Hoàn thiện báo cáo Sprint 2',
              durationMinutes: 150
            }
          ],
          createdAt: new Date('2026-10-07T07:15:40Z')
        }
      ]
    });
    console.log(`   ✅ Đã tạo cuộc hội thoại mẫu 2: "${conv2Title}"`);
  } else {
    console.log(`   ℹ️ Cuộc hội thoại 2 đã có sẵn.`);
  }

  await mongoose.disconnect();
  console.log('🎉 [MongoDB Atlas] Hoàn tất nạp dữ liệu hội thoại vào MongoDB Atlas Cloud!\n');
}

async function main() {
  try {
    await seedPostgres();
    await seedMongo();
    console.log('🌟 [THÀNH CÔNG RỰC RỠ] Đã hoàn thành 100% tạo dữ liệu mẫu cho cả PostgreSQL và MongoDB!');
  } catch (err) {
    console.error('❌ Lỗi trong quá trình nạp dữ liệu:', err);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

main();
