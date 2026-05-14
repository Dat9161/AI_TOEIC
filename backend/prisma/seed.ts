
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcrypt';

const connectionString = process.env.DATABASE_URL ?? '';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

// Difficulty distribution: 30% Easy, 50% Medium, 20% Hard
function getDifficulty(index: number, total: number): 'EASY' | 'MEDIUM' | 'HARD' {
  const ratio = index / total;
  if (ratio < 0.3) return 'EASY';
  if (ratio < 0.8) return 'MEDIUM';
  return 'HARD';
}

const topics = ['business', 'travel', 'health', 'technology', 'education', 'environment', 'finance', 'communication'];

function getTopic(index: number): string {
  return topics[index % topics.length];
}

async function seedUsers() {
  console.log('Seeding users...');

  const adminHash = await bcrypt.hash('Admin@123456', 12);
  const userHash = await bcrypt.hash('User@123456', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@toeic.dev' },
    update: {},
    create: {
      email: 'admin@toeic.dev',
      passwordHash: adminHash,
      displayName: 'Admin',
      role: 'ADMIN',
      subscriptionTier: 'PREMIUM',
      preferredLanguage: 'vi',
    },
  });

  const testUsers = [
    { email: 'alice@toeic.dev', displayName: 'Alice Nguyen', tier: 'FREE' as const },
    { email: 'bob@toeic.dev', displayName: 'Bob Tran', tier: 'PREMIUM' as const },
    { email: 'charlie@toeic.dev', displayName: 'Charlie Le', tier: 'FREE' as const },
  ];

  for (const u of testUsers) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash: userHash,
        displayName: u.displayName,
        role: 'USER',
        subscriptionTier: u.tier,
        preferredLanguage: 'vi',
      },
    });
  }

  console.log(`Created admin: ${admin.email} and ${testUsers.length} test users`);
  return admin;
}

async function seedPart1Questions() {
  console.log('Seeding Part 1 questions (30)...');
  const questions: { id: string }[] = [];

  const part1Data = [
    { text: 'What is the man doing in the photograph?', options: ['He is reading a book', 'He is writing on a whiteboard', 'He is talking on the phone', 'He is eating lunch'], correct: 1, explanation: 'The man is clearly writing on the whiteboard with a marker.' },
    { text: 'Where is the woman standing?', options: ['Near a window', 'Behind a counter', 'In a parking lot', 'On a staircase'], correct: 1, explanation: 'The woman is positioned behind a service counter.' },
    { text: 'What are the people doing?', options: ['They are having a meeting', 'They are eating at a restaurant', 'They are shopping at a store', 'They are waiting for a bus'], correct: 0, explanation: 'The people are seated around a table in a conference room setting.' },
    { text: 'What is on the table?', options: ['A laptop and some papers', 'A vase of flowers', 'A telephone', 'A stack of books'], correct: 0, explanation: 'The table has a laptop computer and several documents on it.' },
    { text: 'What is the woman holding?', options: ['A briefcase', 'A shopping bag', 'A folder', 'A coffee cup'], correct: 2, explanation: 'The woman is holding a folder with documents inside.' },
  ];

  for (let i = 0; i < 30; i++) {
    const data = part1Data[i % part1Data.length];
    const difficulty = getDifficulty(i, 30);
    const q = await prisma.question.create({
      data: {
        toeicFormat: 'L_R',
        partNumber: 1,
        skill: 'LISTENING',
        difficulty,
        topic: getTopic(i),
        questionType: 'SINGLE_CHOICE',
        questionText: `[Part 1 - Q${i + 1}] ${data.text}`,
        explanation: data.explanation,
        audioUrl: `/audio/part1/q${String(i + 1).padStart(3, '0')}.mp3`,
        transcript: `[Audio transcript for Part 1 question ${i + 1}. The photograph shows a workplace scene.]`,
        answerOptions: {
          create: data.options.map((content, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx],
            content,
            isCorrect: idx === data.correct,
          })),
        },
      },
    });
    questions.push(q);
  }

  console.log(`Created ${questions.length} Part 1 questions`);
  return questions;
}

async function seedPart2Questions() {
  console.log('Seeding Part 2 questions (60)...');
  const questions: { id: string }[] = [];

  const part2Data = [
    { text: 'When will the meeting start?', options: ['At 2 PM', 'Tomorrow morning', 'Next week', 'In an hour'], correct: 0, explanation: 'The response "At 2 PM" directly answers the when question.' },
    { text: 'Where is the conference room?', options: ['On the third floor', 'Yes, it is', 'I will check', 'Next to the elevator'], correct: 3, explanation: '"Next to the elevator" gives a specific location.' },
    { text: 'Who is responsible for the project?', options: ['Since last month', 'Sarah from marketing', 'The budget is approved', 'We need more time'], correct: 1, explanation: '"Sarah from marketing" identifies the responsible person.' },
    { text: 'How long will the presentation take?', options: ['About 30 minutes', 'In the main hall', 'Yes, I agree', 'The slides are ready'], correct: 0, explanation: '"About 30 minutes" answers the duration question.' },
    { text: 'Why was the order delayed?', options: ['It arrived yesterday', 'Due to shipping issues', 'The price is correct', 'We ordered last week'], correct: 1, explanation: '"Due to shipping issues" provides the reason for the delay.' },
    { text: 'Could you send me the report?', options: ['Sure, I will email it now', 'The report is long', 'Yes, it was sent', 'I read it already'], correct: 0, explanation: '"Sure, I will email it now" is the most appropriate response to a request.' },
    { text: 'Have you met the new manager?', options: ['She started on Monday', 'Yes, briefly yesterday', 'The manager is busy', 'I will meet her soon'], correct: 1, explanation: '"Yes, briefly yesterday" directly answers the yes/no question.' },
    { text: 'What time does the store close?', options: ['It closes at 9 PM', 'The store is large', 'We open at 8 AM', 'On weekdays only'], correct: 0, explanation: '"It closes at 9 PM" directly answers the closing time question.' },
  ];

  for (let i = 0; i < 60; i++) {
    const data = part2Data[i % part2Data.length];
    const difficulty = getDifficulty(i, 60);
    const q = await prisma.question.create({
      data: {
        toeicFormat: 'L_R',
        partNumber: 2,
        skill: 'LISTENING',
        difficulty,
        topic: getTopic(i),
        questionType: 'SINGLE_CHOICE',
        questionText: `[Part 2 - Q${i + 1}] ${data.text}`,
        explanation: data.explanation,
        audioUrl: `/audio/part2/q${String(i + 1).padStart(3, '0')}.mp3`,
        transcript: `[Audio transcript for Part 2 question ${i + 1}. Question: "${data.text}"]`,
        answerOptions: {
          create: data.options.map((content, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx],
            content,
            isCorrect: idx === data.correct,
          })),
        },
      },
    });
    questions.push(q);
  }

  console.log(`Created ${questions.length} Part 2 questions`);
  return questions;
}

async function seedPart3Questions() {
  console.log('Seeding Part 3 questions (60, grouped in sets of 3)...');
  const questions: { id: string }[] = [];

  const conversations = [
    {
      transcript: 'M: Hi, I need to reschedule my appointment for tomorrow. W: Of course. What time works for you? M: How about Thursday at 3 PM? W: That works perfectly. I will update the calendar.',
      qs: [
        { text: 'Why is the man calling?', options: ['To cancel an appointment', 'To reschedule an appointment', 'To make a new appointment', 'To confirm an appointment'], correct: 1, explanation: 'The man says he needs to reschedule his appointment.' },
        { text: 'When does the man want to meet?', options: ['Tomorrow', 'Wednesday', 'Thursday at 3 PM', 'Friday morning'], correct: 2, explanation: 'The man suggests Thursday at 3 PM.' },
        { text: 'What will the woman do?', options: ['Call back later', 'Update the calendar', 'Send an email', 'Check availability'], correct: 1, explanation: 'The woman says she will update the calendar.' },
      ],
    },
    {
      transcript: 'W: Have you reviewed the quarterly report? M: Yes, the sales figures look great. W: I agree. Should we present it to the board on Friday? M: That sounds like a good plan.',
      qs: [
        { text: 'What are they discussing?', options: ['A budget proposal', 'A quarterly report', 'A marketing plan', 'A hiring decision'], correct: 1, explanation: 'They are discussing the quarterly report.' },
        { text: 'How do the sales figures look?', options: ['Disappointing', 'Average', 'Great', 'Unclear'], correct: 2, explanation: 'The man says the sales figures look great.' },
        { text: 'When will they present to the board?', options: ['Monday', 'Wednesday', 'Thursday', 'Friday'], correct: 3, explanation: 'They plan to present on Friday.' },
      ],
    },
    {
      transcript: 'M: The printer is not working again. W: Did you try restarting it? M: Yes, but it still shows an error. W: I will call IT support right away.',
      qs: [
        { text: 'What is the problem?', options: ['The computer crashed', 'The printer is not working', 'The internet is down', 'The phone is broken'], correct: 1, explanation: 'The man says the printer is not working.' },
        { text: 'What did the man already try?', options: ['Calling IT support', 'Replacing the ink', 'Restarting the printer', 'Checking the cables'], correct: 2, explanation: 'The man says he tried restarting it.' },
        { text: 'What will the woman do?', options: ['Fix the printer herself', 'Call IT support', 'Order a new printer', 'Send an email'], correct: 1, explanation: 'The woman says she will call IT support.' },
      ],
    },
    {
      transcript: 'W: Are you coming to the team lunch today? M: I would love to, but I have a client call at noon. W: The lunch is at 1 PM, so you should be fine. M: Perfect, I will be there.',
      qs: [
        { text: 'What event is being discussed?', options: ['A team meeting', 'A client presentation', 'A team lunch', 'A training session'], correct: 2, explanation: 'They are discussing the team lunch.' },
        { text: 'Why was the man initially hesitant?', options: ['He had a meeting', 'He had a client call at noon', 'He was not feeling well', 'He had another lunch'], correct: 1, explanation: 'The man has a client call at noon.' },
        { text: 'What time is the lunch?', options: ['12 PM', '1 PM', '2 PM', '3 PM'], correct: 1, explanation: 'The woman says the lunch is at 1 PM.' },
      ],
    },
    {
      transcript: 'M: I heard we are moving to a new office next month. W: Yes, the new location is much bigger. M: Will we have enough parking spaces? W: There is a parking garage with 200 spaces.',
      qs: [
        { text: 'What are they talking about?', options: ['A new employee', 'Moving to a new office', 'Renovating the current office', 'A parking problem'], correct: 1, explanation: 'They are discussing moving to a new office.' },
        { text: 'How is the new location compared to the current one?', options: ['Smaller', 'The same size', 'Much bigger', 'Slightly bigger'], correct: 2, explanation: 'The woman says the new location is much bigger.' },
        { text: 'How many parking spaces are available?', options: ['100', '150', '200', '250'], correct: 2, explanation: 'There is a parking garage with 200 spaces.' },
      ],
    },
  ];

  let qIndex = 0;
  for (let convIdx = 0; convIdx < 20; convIdx++) {
    const conv = conversations[convIdx % conversations.length];
    const audioUrl = `/audio/part3/conv${String(convIdx + 1).padStart(3, '0')}.mp3`;

    for (let qInConv = 0; qInConv < 3; qInConv++) {
      const qData = conv.qs[qInConv];
      const difficulty = getDifficulty(qIndex, 60);
      const q = await prisma.question.create({
        data: {
          toeicFormat: 'L_R',
          partNumber: 3,
          skill: 'LISTENING',
          difficulty,
          topic: getTopic(qIndex),
          questionType: 'SINGLE_CHOICE',
          questionText: `[Part 3 - Conv${convIdx + 1} Q${qInConv + 1}] ${qData.text}`,
          explanation: qData.explanation,
          audioUrl,
          transcript: conv.transcript,
          orderInPassage: qInConv + 1,
          answerOptions: {
            create: qData.options.map((content, idx) => ({
              label: ['A', 'B', 'C', 'D'][idx],
              content,
              isCorrect: idx === qData.correct,
            })),
          },
        },
      });
      questions.push(q);
      qIndex++;
    }
  }

  console.log(`Created ${questions.length} Part 3 questions`);
  return questions;
}

async function seedPart4Questions() {
  console.log('Seeding Part 4 questions (60, grouped in sets of 3)...');
  const questions: { id: string }[] = [];

  const talks = [
    {
      transcript: 'Good morning, this is a reminder that the annual company picnic will be held this Saturday at Riverside Park. All employees and their families are welcome. Please bring your own chairs and blankets. Food and beverages will be provided. The event starts at 11 AM and ends at 4 PM.',
      qs: [
        { text: 'What is the announcement about?', options: ['A company meeting', 'An annual picnic', 'A training event', 'A product launch'], correct: 1, explanation: 'The announcement is about the annual company picnic.' },
        { text: 'Where will the event be held?', options: ['At the office', 'At a hotel', 'At Riverside Park', 'At a community center'], correct: 2, explanation: 'The event will be held at Riverside Park.' },
        { text: 'What should employees bring?', options: ['Food and drinks', 'Their own chairs and blankets', 'A gift for colleagues', 'Their work laptops'], correct: 1, explanation: 'Employees should bring their own chairs and blankets.' },
      ],
    },
    {
      transcript: 'Attention all passengers. Flight 247 to Tokyo has been delayed due to technical maintenance. The new departure time is 6:30 PM. We apologize for the inconvenience. Passengers may visit the airline lounge on Level 3 for complimentary refreshments. Please listen for further announcements.',
      qs: [
        { text: 'Why is the flight delayed?', options: ['Bad weather', 'Technical maintenance', 'Crew shortage', 'Air traffic control'], correct: 1, explanation: 'The flight is delayed due to technical maintenance.' },
        { text: 'What is the new departure time?', options: ['5:30 PM', '6:00 PM', '6:30 PM', '7:00 PM'], correct: 2, explanation: 'The new departure time is 6:30 PM.' },
        { text: 'What is offered to passengers?', options: ['Hotel accommodation', 'Complimentary refreshments', 'A refund', 'A seat upgrade'], correct: 1, explanation: 'Complimentary refreshments are available in the airline lounge.' },
      ],
    },
    {
      transcript: 'Welcome to the quarterly earnings call. I am pleased to report that our revenue increased by 15% compared to last year. Our new product line has been particularly successful, accounting for 30% of total sales. We plan to expand into three new markets in the coming quarter. Thank you for your continued support.',
      qs: [
        { text: 'What type of call is this?', options: ['A sales call', 'A quarterly earnings call', 'A product launch call', 'A customer service call'], correct: 1, explanation: 'This is a quarterly earnings call.' },
        { text: 'By how much did revenue increase?', options: ['10%', '15%', '20%', '30%'], correct: 1, explanation: 'Revenue increased by 15% compared to last year.' },
        { text: 'What does the company plan to do next quarter?', options: ['Launch a new product', 'Reduce costs', 'Expand into three new markets', 'Hire more staff'], correct: 2, explanation: 'The company plans to expand into three new markets.' },
      ],
    },
    {
      transcript: 'This is a message for all staff. The building maintenance team will be conducting fire safety inspections on Wednesday between 9 AM and 12 PM. During this time, please ensure all fire exits are clear and accessible. Employees on floors 4 through 6 will need to temporarily relocate to the conference rooms on floor 2.',
      qs: [
        { text: 'What will happen on Wednesday?', options: ['A fire drill', 'Fire safety inspections', 'Building renovations', 'A staff meeting'], correct: 1, explanation: 'Fire safety inspections will be conducted on Wednesday.' },
        { text: 'What should employees ensure?', options: ['Their desks are clean', 'Fire exits are clear', 'Computers are turned off', 'Doors are locked'], correct: 1, explanation: 'Employees should ensure all fire exits are clear and accessible.' },
        { text: 'Where will employees from floors 4-6 go?', options: ['To the lobby', 'To the cafeteria', 'To conference rooms on floor 2', 'To another building'], correct: 2, explanation: 'They will temporarily relocate to conference rooms on floor 2.' },
      ],
    },
    {
      transcript: 'Good afternoon, shoppers. Today only, we are offering a 20% discount on all electronics in our store. This includes televisions, laptops, and smartphones. The sale ends at closing time tonight at 9 PM. Our staff are available to assist you with any questions. Thank you for shopping with us.',
      qs: [
        { text: 'What discount is being offered?', options: ['10%', '15%', '20%', '25%'], correct: 2, explanation: 'A 20% discount is being offered on all electronics.' },
        { text: 'Which items are included in the sale?', options: ['Clothing and accessories', 'Electronics', 'Furniture', 'Food items'], correct: 1, explanation: 'All electronics including TVs, laptops, and smartphones are included.' },
        { text: 'When does the sale end?', options: ['At 6 PM', 'At 8 PM', 'At 9 PM', 'Tomorrow morning'], correct: 2, explanation: 'The sale ends at closing time tonight at 9 PM.' },
      ],
    },
  ];

  let qIndex = 0;
  for (let talkIdx = 0; talkIdx < 20; talkIdx++) {
    const talk = talks[talkIdx % talks.length];
    const audioUrl = `/audio/part4/talk${String(talkIdx + 1).padStart(3, '0')}.mp3`;

    for (let qInTalk = 0; qInTalk < 3; qInTalk++) {
      const qData = talk.qs[qInTalk];
      const difficulty = getDifficulty(qIndex, 60);
      const q = await prisma.question.create({
        data: {
          toeicFormat: 'L_R',
          partNumber: 4,
          skill: 'LISTENING',
          difficulty,
          topic: getTopic(qIndex),
          questionType: 'SINGLE_CHOICE',
          questionText: `[Part 4 - Talk${talkIdx + 1} Q${qInTalk + 1}] ${qData.text}`,
          explanation: qData.explanation,
          audioUrl,
          transcript: talk.transcript,
          orderInPassage: qInTalk + 1,
          answerOptions: {
            create: qData.options.map((content, idx) => ({
              label: ['A', 'B', 'C', 'D'][idx],
              content,
              isCorrect: idx === qData.correct,
            })),
          },
        },
      });
      questions.push(q);
      qIndex++;
    }
  }

  console.log(`Created ${questions.length} Part 4 questions`);
  return questions;
}

async function seedPart5Questions() {
  console.log('Seeding Part 5 questions (80)...');
  const questions: { id: string }[] = [];

  const part5Data = [
    { text: 'The manager asked all employees to _____ their reports by Friday.', options: ['submit', 'submitting', 'submitted', 'submission'], correct: 0, explanation: '"Submit" is the correct infinitive form after "asked to".' },
    { text: 'The new policy will _____ effect next month.', options: ['take', 'make', 'do', 'get'], correct: 0, explanation: '"Take effect" is the correct collocation.' },
    { text: 'All participants _____ required to register in advance.', options: ['is', 'are', 'was', 'were'], correct: 1, explanation: '"All participants" is plural, so "are" is correct.' },
    { text: 'The conference room is _____ for the afternoon meeting.', options: ['available', 'availability', 'availably', 'avail'], correct: 0, explanation: '"Available" is the correct adjective form.' },
    { text: 'Please _____ the form completely before submitting it.', options: ['complete', 'completion', 'completely', 'completed'], correct: 0, explanation: '"Complete" is the correct verb form in this imperative sentence.' },
    { text: 'The company has _____ its annual revenue target.', options: ['exceed', 'exceeded', 'exceeding', 'exceedingly'], correct: 1, explanation: '"Exceeded" is the correct past participle after "has".' },
    { text: 'The new software _____ be installed on all computers by IT.', options: ['should', 'would', 'could', 'might'], correct: 0, explanation: '"Should" expresses obligation or recommendation.' },
    { text: 'Employees are encouraged to _____ their ideas at the meeting.', options: ['share', 'sharing', 'shared', 'shares'], correct: 0, explanation: '"Share" is the correct infinitive form after "encouraged to".' },
    { text: 'The project was completed _____ schedule.', options: ['ahead of', 'in front of', 'before of', 'prior than'], correct: 0, explanation: '"Ahead of schedule" is the correct expression.' },
    { text: 'The sales team _____ a 20% increase in revenue last quarter.', options: ['achieve', 'achieved', 'achieving', 'achievement'], correct: 1, explanation: '"Achieved" is the correct simple past tense.' },
  ];

  for (let i = 0; i < 80; i++) {
    const data = part5Data[i % part5Data.length];
    const difficulty = getDifficulty(i, 80);
    const q = await prisma.question.create({
      data: {
        toeicFormat: 'L_R',
        partNumber: 5,
        skill: 'READING',
        difficulty,
        topic: getTopic(i),
        questionType: 'SINGLE_CHOICE',
        questionText: `[Part 5 - Q${i + 1}] ${data.text}`,
        explanation: data.explanation,
        answerOptions: {
          create: data.options.map((content, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx],
            content,
            isCorrect: idx === data.correct,
          })),
        },
      },
    });
    questions.push(q);
  }

  console.log(`Created ${questions.length} Part 5 questions`);
  return questions;
}

async function seedPart6Questions() {
  console.log('Seeding Part 6 questions (40, grouped in sets of 4 with passages)...');
  const questions: { id: string }[] = [];

  const passages = [
    {
      content: `Dear Mr. Johnson,

I am writing to follow up on our meeting last Tuesday regarding the new marketing campaign. As discussed, we need to finalize the budget by the end of this week. Please review the attached proposal and let me know if you have any questions or concerns.

We are looking forward to your feedback and hope to proceed with the campaign as planned. The launch date is set for the first of next month, so timely approval is essential.

Best regards,
Sarah Chen
Marketing Director`,
      qs: [
        { text: 'The letter is written to _____ the meeting.', options: ['schedule', 'follow up on', 'cancel', 'prepare for'], correct: 1, explanation: '"Follow up on" means to check on progress after a previous event.' },
        { text: 'The budget needs to be finalized _____ the end of this week.', options: ['before', 'by', 'until', 'after'], correct: 1, explanation: '"By" indicates a deadline.' },
        { text: 'The writer asks Mr. Johnson to _____ the proposal.', options: ['write', 'review', 'approve', 'reject'], correct: 1, explanation: 'The writer asks him to review the attached proposal.' },
        { text: 'The campaign is scheduled to _____ next month.', options: ['end', 'launch', 'pause', 'review'], correct: 1, explanation: 'The launch date is set for the first of next month.' },
      ],
    },
    {
      content: `NOTICE TO ALL STAFF

The annual performance reviews will be conducted during the month of November. All managers are required to complete the evaluation forms for their team members by November 15th.

Employees will receive their review results by November 30th. If you have any questions about the review process, please contact the Human Resources department.

Thank you for your cooperation.`,
      qs: [
        { text: 'When will the performance reviews take place?', options: ['October', 'November', 'December', 'January'], correct: 1, explanation: 'The reviews will be conducted during November.' },
        { text: 'Managers must complete evaluation forms by _____.', options: ['November 1st', 'November 15th', 'November 30th', 'December 1st'], correct: 1, explanation: 'The deadline for managers is November 15th.' },
        { text: 'Employees will receive their results by _____.', options: ['November 15th', 'November 20th', 'November 30th', 'December 15th'], correct: 2, explanation: 'Results will be received by November 30th.' },
        { text: 'Who should employees contact with questions?', options: ['Their manager', 'The CEO', 'Human Resources', 'The IT department'], correct: 2, explanation: 'Questions should be directed to the Human Resources department.' },
      ],
    },
  ];

  for (let passageIdx = 0; passageIdx < 10; passageIdx++) {
    const passageData = passages[passageIdx % passages.length];

    const passage = await prisma.passage.create({
      data: {
        content: passageData.content,
      },
    });

    for (let qInPassage = 0; qInPassage < 4; qInPassage++) {
      const qData = passageData.qs[qInPassage];
      const qIndex = passageIdx * 4 + qInPassage;
      const difficulty = getDifficulty(qIndex, 40);

      const q = await prisma.question.create({
        data: {
          passageId: passage.id,
          toeicFormat: 'L_R',
          partNumber: 6,
          skill: 'READING',
          difficulty,
          topic: getTopic(qIndex),
          questionType: 'SINGLE_CHOICE',
          questionText: `[Part 6 - Passage${passageIdx + 1} Q${qInPassage + 1}] ${qData.text}`,
          explanation: qData.explanation,
          orderInPassage: qInPassage + 1,
          answerOptions: {
            create: qData.options.map((content, idx) => ({
              label: ['A', 'B', 'C', 'D'][idx],
              content,
              isCorrect: idx === qData.correct,
            })),
          },
        },
      });
      questions.push(q);
    }
  }

  console.log(`Created ${questions.length} Part 6 questions`);
  return questions;
}

async function seedPart7Questions() {
  console.log('Seeding Part 7 questions (80, grouped with passages)...');
  const questions: { id: string }[] = [];

  const readingPassages = [
    {
      content: `MEMORANDUM

To: All Department Heads
From: Robert Williams, CEO
Date: October 15
Subject: New Remote Work Policy

Effective November 1st, all employees will be eligible to work remotely up to three days per week. This policy applies to all full-time employees who have been with the company for at least six months.

To participate in the remote work program, employees must:
1. Submit a remote work request form to their manager
2. Ensure they have a reliable internet connection at home
3. Be available during core business hours (9 AM - 3 PM)
4. Attend all required in-person meetings

Department heads are responsible for ensuring their teams maintain productivity while working remotely. Any concerns should be directed to the HR department.`,
      qs: [
        { text: 'What is the main purpose of this memo?', options: ['To announce a new hiring policy', 'To introduce a remote work policy', 'To schedule a company meeting', 'To announce a salary increase'], correct: 1, explanation: 'The memo is about the new remote work policy.' },
        { text: 'How many days per week can employees work remotely?', options: ['One day', 'Two days', 'Three days', 'Five days'], correct: 2, explanation: 'Employees can work remotely up to three days per week.' },
        { text: 'Who is eligible for the remote work program?', options: ['All employees', 'Part-time employees only', 'Full-time employees with at least 6 months tenure', 'New employees'], correct: 2, explanation: 'Full-time employees who have been with the company for at least six months are eligible.' },
        { text: 'What are the core business hours?', options: ['8 AM - 4 PM', '9 AM - 3 PM', '9 AM - 5 PM', '10 AM - 4 PM'], correct: 1, explanation: 'Core business hours are 9 AM to 3 PM.' },
      ],
    },
    {
      content: `PRODUCT REVIEW: TechPro Wireless Headphones

Rating: 4.5/5 stars

I purchased these headphones three months ago and have been using them daily for work calls and music. The sound quality is exceptional, with deep bass and clear highs. The noise cancellation feature works remarkably well in busy office environments.

Battery life is impressive at 30 hours on a single charge. The headphones also come with a quick charge feature that provides 3 hours of playback from just 15 minutes of charging.

The only minor drawback is that the ear cushions can become slightly uncomfortable after extended use of more than 4 hours. However, this is a minor issue compared to the overall excellent performance.

I would highly recommend these headphones to anyone looking for a premium audio experience for both work and leisure.`,
      qs: [
        { text: 'How long has the reviewer been using the headphones?', options: ['One month', 'Two months', 'Three months', 'Six months'], correct: 2, explanation: 'The reviewer purchased them three months ago.' },
        { text: 'What is the battery life of the headphones?', options: ['20 hours', '25 hours', '30 hours', '35 hours'], correct: 2, explanation: 'The battery life is 30 hours on a single charge.' },
        { text: 'What is the main complaint about the headphones?', options: ['Poor sound quality', 'Short battery life', 'Uncomfortable ear cushions after extended use', 'Expensive price'], correct: 2, explanation: 'The ear cushions can become uncomfortable after more than 4 hours of use.' },
        { text: 'What does the reviewer recommend?', options: ['Returning the product', 'Buying the headphones', 'Waiting for a newer model', 'Choosing a different brand'], correct: 1, explanation: 'The reviewer highly recommends the headphones.' },
      ],
    },
    {
      content: `JOB POSTING

Position: Senior Marketing Manager
Company: Global Tech Solutions
Location: New York, NY (Hybrid)
Salary: $85,000 - $110,000 per year

Responsibilities:
- Develop and implement comprehensive marketing strategies
- Manage a team of 5-8 marketing professionals
- Oversee digital marketing campaigns across multiple platforms
- Analyze market trends and competitor activities
- Collaborate with sales and product teams

Requirements:
- Bachelor's degree in Marketing or related field
- Minimum 5 years of marketing experience
- Proven track record in digital marketing
- Strong leadership and communication skills
- Experience with marketing analytics tools

Benefits include health insurance, 401(k) matching, and 20 days of paid vacation.

To apply, send your resume and cover letter to careers@globaltech.com`,
      qs: [
        { text: 'What type of position is being advertised?', options: ['Junior Marketing Associate', 'Senior Marketing Manager', 'Marketing Director', 'Digital Marketing Specialist'], correct: 1, explanation: 'The position is Senior Marketing Manager.' },
        { text: 'How many people will the manager oversee?', options: ['2-4 people', '5-8 people', '10-15 people', '20+ people'], correct: 1, explanation: 'The manager will oversee a team of 5-8 marketing professionals.' },
        { text: 'What is the minimum experience required?', options: ['2 years', '3 years', '5 years', '7 years'], correct: 2, explanation: 'A minimum of 5 years of marketing experience is required.' },
        { text: 'How should applicants apply?', options: ['By phone', 'In person', 'Via email', 'Through a website'], correct: 2, explanation: 'Applicants should send their resume and cover letter to the email address provided.' },
      ],
    },
    {
      content: `CUSTOMER SERVICE NOTICE

Dear Valued Customer,

We are writing to inform you of an important update to our service terms. Effective January 1st, we will be implementing the following changes:

1. Monthly subscription fee will increase from $9.99 to $12.99
2. Premium features will now include unlimited cloud storage
3. Customer support hours will be extended to 24/7
4. New mobile app features will be available

We understand that price changes can be inconvenient, and we want to assure you that these changes reflect our commitment to providing you with the best possible service. The additional revenue will be invested in improving our infrastructure and adding new features.

If you wish to cancel your subscription before the changes take effect, please do so by December 31st. Otherwise, your subscription will automatically renew at the new rate.

Thank you for your continued loyalty.

Customer Service Team`,
      qs: [
        { text: 'What is the main purpose of this notice?', options: ['To announce a new product', 'To inform customers of service changes', 'To offer a discount', 'To request feedback'], correct: 1, explanation: 'The notice informs customers of important updates to service terms.' },
        { text: 'What will the new monthly subscription fee be?', options: ['$9.99', '$10.99', '$11.99', '$12.99'], correct: 3, explanation: 'The fee will increase to $12.99.' },
        { text: 'What new benefit will premium subscribers receive?', options: ['Free shipping', 'Unlimited cloud storage', 'A free trial', 'A discount on other products'], correct: 1, explanation: 'Premium features will now include unlimited cloud storage.' },
        { text: 'By when must customers cancel to avoid the new rate?', options: ['November 30th', 'December 15th', 'December 31st', 'January 1st'], correct: 2, explanation: 'Customers must cancel by December 31st to avoid the new rate.' },
      ],
    },
    {
      content: `CONFERENCE AGENDA

Annual Business Innovation Summit
Date: March 15-16
Venue: Grand Convention Center, Chicago

Day 1 - March 15
9:00 AM - Opening Keynote: "The Future of Business Technology"
10:30 AM - Panel Discussion: "AI in the Workplace"
12:00 PM - Networking Lunch
2:00 PM - Workshop: "Digital Transformation Strategies"
4:00 PM - Breakout Sessions
6:00 PM - Evening Reception

Day 2 - March 16
9:00 AM - Keynote: "Sustainable Business Practices"
11:00 AM - Case Studies Presentation
1:00 PM - Lunch and Networking
3:00 PM - Interactive Workshop: "Innovation in Practice"
5:00 PM - Closing Ceremony and Awards

Registration fee: $299 per person (includes meals and materials)
Early bird discount: 20% off if registered before February 1st`,
      qs: [
        { text: 'Where will the conference be held?', options: ['New York', 'Los Angeles', 'Chicago', 'Boston'], correct: 2, explanation: 'The conference will be held at the Grand Convention Center in Chicago.' },
        { text: 'What is the topic of the Day 1 opening keynote?', options: ['Sustainable Business Practices', 'AI in the Workplace', 'The Future of Business Technology', 'Digital Transformation'], correct: 2, explanation: 'The opening keynote is "The Future of Business Technology".' },
        { text: 'What is the registration fee?', options: ['$199', '$249', '$299', '$349'], correct: 2, explanation: 'The registration fee is $299 per person.' },
        { text: 'What discount is available for early registration?', options: ['10%', '15%', '20%', '25%'], correct: 2, explanation: 'A 20% early bird discount is available for registration before February 1st.' },
      ],
    },
  ];

  for (let passageIdx = 0; passageIdx < 20; passageIdx++) {
    const passageData = readingPassages[passageIdx % readingPassages.length];

    const passage = await prisma.passage.create({
      data: {
        content: passageData.content,
      },
    });

    for (let qInPassage = 0; qInPassage < 4; qInPassage++) {
      const qData = passageData.qs[qInPassage];
      const qIndex = passageIdx * 4 + qInPassage;
      const difficulty = getDifficulty(qIndex, 80);

      const q = await prisma.question.create({
        data: {
          passageId: passage.id,
          toeicFormat: 'L_R',
          partNumber: 7,
          skill: 'READING',
          difficulty,
          topic: getTopic(qIndex),
          questionType: 'SINGLE_CHOICE',
          questionText: `[Part 7 - Passage${passageIdx + 1} Q${qInPassage + 1}] ${qData.text}`,
          explanation: qData.explanation,
          orderInPassage: qInPassage + 1,
          answerOptions: {
            create: qData.options.map((content, idx) => ({
              label: ['A', 'B', 'C', 'D'][idx],
              content,
              isCorrect: idx === qData.correct,
            })),
          },
        },
      });
      questions.push(q);
    }
  }

  console.log(`Created ${questions.length} Part 7 questions`);
  return questions;
}

async function seedFeatureFlags(adminId: string) {
  console.log('Seeding feature flags...');

  const flags = [
    { key: 'ai_explanation_enabled', enabled: true, description: 'Enable/disable AI explanation feature' },
    { key: 'ai_dictionary_enabled', enabled: true, description: 'Enable/disable AI dictionary feature' },
    { key: 'full_test_nav_restriction', enabled: true, description: 'Restrict navigation in Full Test mode' },
    { key: 'ai_chat_enabled', enabled: true, description: 'Enable/disable AI chat feature' },
  ];

  for (const flag of flags) {
    await prisma.featureFlag.upsert({
      where: { flagKey: flag.key },
      update: { isEnabled: flag.enabled },
      create: {
        flagKey: flag.key,
        isEnabled: flag.enabled,
        description: flag.description,
        updatedBy: adminId,
      },
    });
  }

  console.log(`Created ${flags.length} feature flags`);
}

async function seedAIPromptConfigs(adminId: string) {
  console.log('Seeding AI prompt configs...');

  const prompts = [
    {
      type: 'DICTIONARY' as const,
      template: `System: You are a concise English-Vietnamese dictionary assistant for TOEIC learners. Always respond in valid JSON format only. No extra text outside JSON.

User: Look up the word: "{{word}}"
Context (if provided): "{{context}}"

Respond with this exact JSON structure:
{
  "word": "{{word}}",
  "ipa": "/pronunciation/",
  "partOfSpeech": "noun|verb|adjective|adverb|...",
  "definitionEn": "Clear English definition",
  "definitionVi": "Định nghĩa tiếng Việt",
  "examples": [
    "Example sentence 1 using the word in TOEIC context.",
    "Example sentence 2 using the word in TOEIC context."
  ],
  "synonyms": ["word1", "word2", "word3"],
  "antonyms": ["word1", "word2", "word3"]
}`,
    },
    {
      type: 'EXPLANATION' as const,
      template: `System: You are a TOEIC expert tutor. Explain questions clearly for B1-B2 English learners. Always respond in valid JSON format only. Keep explanations concise (under 750 tokens total).

User: 
Question: "{{questionText}}"
Options:
A. {{optionA}}
B. {{optionB}}
C. {{optionC}}
D. {{optionD}}
Correct Answer: {{correctAnswer}}
Part: {{partNumber}}
{{#if transcript}}Audio Transcript: "{{transcript}}"{{/if}}

Explain why the correct answer is correct and why each wrong answer is wrong. Include a TOEIC tip if relevant.

Respond with this exact JSON structure:
{
  "correctAnswerRationale": "Why {{correctAnswer}} is correct...",
  "incorrectAnswerRationales": {
    "A": "Why A is wrong (omit if A is correct)",
    "B": "Why B is wrong (omit if B is correct)",
    "C": "Why C is wrong (omit if C is correct)",
    "D": "Why D is wrong (omit if D is correct)"
  },
  "toeicTip": "Optional: A relevant TOEIC strategy tip for this question type"
}`,
    },
    {
      type: 'CHAT' as const,
      template: `System: You are a helpful TOEIC tutor. Answer follow-up questions about a specific TOEIC question. Be concise and educational. Respond in plain text (not JSON). Keep responses under 300 words.

Context:
- Question: "{{questionText}}"
- Correct Answer: {{correctAnswer}}
- Previous explanation: {{previousExplanation}}

Conversation history:
{{#each messages}}
{{role}}: {{content}}
{{/each}}

User: {{currentMessage}}`,
    },
  ];

  for (let i = 0; i < prompts.length; i++) {
    const prompt = prompts[i];
    await prisma.aIPromptConfig.create({
      data: {
        promptType: prompt.type,
        version: 1,
        promptTemplate: prompt.template,
        isActive: true,
        createdBy: adminId,
        activatedAt: new Date(),
      },
    });
  }

  console.log(`Created ${prompts.length} AI prompt configs`);
}

async function main() {
  console.log('Starting seed...');

  try {
    const admin = await seedUsers();
    await seedPart1Questions();
    await seedPart2Questions();
    await seedPart3Questions();
    await seedPart4Questions();
    await seedPart5Questions();
    await seedPart6Questions();
    await seedPart7Questions();
    await seedFeatureFlags(admin.id);
    await seedAIPromptConfigs(admin.id);

    console.log('Seed completed successfully!');
  } catch (error) {
    console.error('Seed failed:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
