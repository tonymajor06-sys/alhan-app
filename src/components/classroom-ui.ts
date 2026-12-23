import { StyleSheet } from 'react-native';

import { AlhanPalette } from '../constants/alhan-colors';
import { toArabicDigits } from '../data/coptic-calendar';
import type { AppLanguage } from '../hooks/use-settings';

// Words and looks for Learn > Classroom, a classroom's page for its teacher, and a classroom's link
const en = {
    title: 'Classroom',
    subtitle: 'Teach hymns to a class, or learn the ones your teacher gives',
    hint: 'A teacher makes a classroom, chooses the hymns to learn and shares its link with everybody. Students open the link and join; the hymns go on their Hymns to learn, and they send their progress back from there.',
    teaching: 'Classrooms I teach',
    joined: 'Classrooms I am in',
    make: '+ Make a classroom',
    name: 'Name of the classroom (e.g. Deacons class)',
    you: 'Your name',
    create: 'Make it',
    cancel: 'Cancel',
    needName: 'Give the classroom a name and write your name, so the students know it is from you.',
    noneJoined: 'When your teacher sends you a classroom link, open it and tap Join.',
    hymns: (n: number) => `${n} ${n === 1 ? 'hymn' : 'hymns'}`,
    of: (t: string) => `with ${t}`,
    // A classroom's page, for its teacher
    share: '↗ Share the classroom link',
    shareHint: 'Send it to everybody in the class. With a class code, hymns you assign later reach them by themselves; without one, share the link again.',
    assigned: 'Hymns to learn',
    noneAssigned: 'No hymns yet. Find them below and tap Assign.',
    find: 'Find a hymn to assign',
    assign: '+ Assign',
    isAssigned: '✓ Assigned',
    remove: 'Remove',
    teacherName: 'Teacher',
    classroomName: 'Name of the classroom',
    delete: 'Delete this classroom',
    deleteSure: 'Delete this classroom? Students who joined keep its hymns.',
    invite: (name: string, teacher: string, url: string) => `Join my classroom “${name}” on Coptic Psalmody, with the hymns to learn${teacher ? ` (${teacher})` : ''}:\n${url}`,
    // A classroom's link, for its students
    classOf: 'Classroom',
    openApp: 'Open in the app',
    openAppHint: 'Have Coptic Psalmody on your phone? Open this classroom there, so your practice is counted.',
    join: 'Join this classroom',
    joinedAdded: (n: number) => (n ? `You joined. ${n} ${n === 1 ? 'hymn was' : 'hymns were'} put on your Hymns to learn.` : 'You joined. Its hymns were already on your Hymns to learn.'),
    isJoined: '✓ You are in this classroom',
    newHymns: (n: number) => `+ Add the ${n} new ${n === 1 ? 'hymn' : 'hymns'}`,
    autoShared: (t: string) => `✓ Nothing to send: the app keeps track of your listening and ${t || 'your teacher'} sees it by itself.`,
    noCodeNotShared: 'This classroom has no class code, so your listening stays on your phone. Ask your teacher for the code.',
    yourName: 'Your name',
    needYourName: 'Write your name first, so your teacher knows it is from you.',
    played: 'played',
    learnt: '✓ learnt',
    notYet: 'not played yet',
    leave: 'Leave this classroom',
    unreadable: 'This classroom link could not be read. Ask your teacher to send it again.',
    // The teacher's list of students
    students: 'Students',
    sortMost: 'Most listened',
    sortName: 'A–Z',
    refresh: '↻ Refresh',
    noStudents: 'No students yet. When students join with the class code, they show here with how long they listened.',
    needCodeForStudents: 'Get a class code above: students who join with it show here, with how long each one listened.',
    noName: '(no name)',
    listened: (seconds: number) => {
      const m = Math.round(seconds / 60);
      return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
    },
    lastHeard: (when: string) => `last listened ${when}`,
    neverHeard: 'not listened yet',
    hymnsPlayed: (n: number, of: number) => `${n} of ${of} hymns played`,
    timesPlayed: (n: number) => `${n}×`,
    learntMark: '✓ learnt',
    removeStudent: 'Remove from the class',
    removeStudentSure: (name: string) => `Remove ${name} from the class list? If they still have the classroom, they come back when they listen again.`,
    couldNotLoad: 'Could not reach copticpsalmody.com to see the students.',
    sharedWithTeacher: 'Your name and how long you listen to these hymns are shared with your teacher.',
    ago: (ms: number) => {
      const min = Math.round(ms / 60000);
      if (min < 2) return 'just now';
      if (min < 60) return `${min} min ago`;
      const h = Math.round(min / 60);
      if (h < 24) return `${h} h ago`;
      const d = Math.round(h / 24);
      return d === 1 ? 'yesterday' : `${d} days ago`;
    },
    // A hymn's ⋯ menu
    addToClassroom: '🎓 Add to a classroom',
    makeOne: '+ Make a classroom',
    // Class codes
    codeTitle: 'Class code',
    getCode: 'Get a class code',
    codeHint: 'Students type it in Learn › Classroom › Join with a code. Hymns you assign later reach them through the code by themselves.',
    gettingCode: 'Getting a code…',
    shareCode: '↗ Share the code',
    codeInvite: (name: string, teacher: string, code: string, url: string) =>
      `Join my classroom “${name}”${teacher ? ` (${teacher})` : ''} on Coptic Psalmody: in the app open Learn › Classroom › Join with a code and type ${code}, or open this link:\n${url}`,
    noInternet: 'Could not reach copticpsalmody.com. Check the internet and try again.',
    synced: '✓ Up to date',
    syncing: 'Updating the code…',
    syncFailed: 'The code is not up to date yet: check the internet.',
    tryAgain: 'Tap to try again.',
    copied: 'Copied. Paste it in a message to send it.',
    joinWithCode: 'Join with a code',
    codePlaceholder: 'Class code (e.g. K7M 4QP)',
    joinCode: 'Join',
    badCode: 'A class code has 6 letters and digits.',
    codeMissing: 'No classroom has this code. Check it with your teacher.',
    loading: 'Opening the classroom…',
    noHymnsYet: 'No hymns have been assigned yet. Open this classroom again later.',
};
const ar: typeof en = {
    title: 'الفصل',
    subtitle: 'علّم الألحان لفصل، أو تعلّم ما يعطيه لك معلّمك',
    hint: 'ينشئ المعلّم فصلًا، ويختار الألحان المطلوب تعلّمها، ويرسل رابطه للجميع. يفتح الطلاب الرابط وينضمون؛ فتُضاف الألحان إلى «ألحان أتعلّمها»، ومن هناك يرسلون تقدّمهم.',
    teaching: 'فصول أعلّمها',
    joined: 'فصول أنا فيها',
    make: '+ أنشئ فصلًا',
    name: 'اسم الفصل (مثل: فصل الشمامسة)',
    you: 'اسمك',
    create: 'أنشئه',
    cancel: 'إلغاء',
    needName: 'اكتب اسم الفصل واسمك، ليعرف الطلاب أنه منك.',
    noneJoined: 'عندما يرسل لك معلّمك رابط فصل، افتحه واضغط «انضم».',
    hymns: (n: number) => `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'ألحان' : 'لحن'}`,
    of: (t: string) => `مع ${t}`,
    // A classroom's page, for its teacher
    share: '↗ أرسل رابط الفصل',
    shareHint: 'أرسله لكل من في الفصل. مع رمز الفصل تصلهم الألحان التي تضيفها لاحقًا تلقائيًا؛ وبدونه أرسل الرابط مرة أخرى.',
    assigned: 'الألحان المطلوب تعلّمها',
    noneAssigned: 'لا ألحان بعد. ابحث عنها بالأسفل واضغط «أضف».',
    find: 'ابحث عن لحن لإضافته',
    assign: '+ أضف',
    isAssigned: '✓ مُضاف',
    remove: 'إزالة',
    teacherName: 'المعلّم',
    classroomName: 'اسم الفصل',
    delete: 'احذف هذا الفصل',
    deleteSure: 'حذف هذا الفصل؟ يحتفظ الطلاب الذين انضموا بألحانه.',
    invite: (name: string, teacher: string, url: string) => `انضم إلى فصلي «${name}» في تطبيق التسبحة القبطية، مع الألحان المطلوب تعلّمها${teacher ? ` (${teacher})` : ''}:\n${url}`,
    // A classroom's link, for its students
    classOf: 'فصل',
    openApp: 'افتح في التطبيق',
    openAppHint: 'هل عندك تطبيق التسبحة القبطية على هاتفك؟ افتح هذا الفصل فيه ليُحسب تدريبك.',
    join: 'انضم إلى هذا الفصل',
    joinedAdded: (n: number) => (n ? `انضممت. أُضيف ${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'ألحان' : 'لحن'} إلى «ألحان أتعلّمها».` : 'انضممت. ألحانه موجودة بالفعل في «ألحان أتعلّمها».'),
    isJoined: '✓ أنت في هذا الفصل',
    newHymns: (n: number) => `+ أضف ${toArabicDigits(n)} ${n >= 3 && n <= 10 ? 'ألحان جديدة' : 'لحن جديد'}`,
    autoShared: (t: string) => `✓ لا داعي للإرسال: التطبيق يسجّل استماعك ويراه ${t || 'معلّمك'} تلقائيًا.`,
    noCodeNotShared: 'هذا الفصل بلا رمز، فيبقى استماعك على هاتفك. اطلب الرمز من معلّمك.',
    yourName: 'اسمك',
    needYourName: 'اكتب اسمك أولًا، ليعرف معلّمك أنه منك.',
    played: 'شُغّل',
    learnt: '✓ تعلّمته',
    notYet: 'لم يُشغَّل بعد',
    leave: 'اخرج من هذا الفصل',
    unreadable: 'تعذّرت قراءة رابط الفصل. اطلب من معلّمك أن يرسله مرة أخرى.',
    // The teacher's list of students
    students: 'الطلاب',
    sortMost: 'الأكثر استماعًا',
    sortName: 'أ–ي',
    refresh: '↻ تحديث',
    noStudents: 'لا طلاب بعد. عندما ينضم الطلاب برمز الفصل يظهرون هنا مع مدة استماع كل منهم.',
    needCodeForStudents: 'احصل على رمز للفصل بالأعلى: الطلاب الذين ينضمون به يظهرون هنا مع مدة استماع كل منهم.',
    noName: '(بلا اسم)',
    listened: (seconds: number) => {
      const m = Math.round(seconds / 60);
      return m < 60 ? `${toArabicDigits(m)} دقيقة` : `${toArabicDigits(Math.floor(m / 60))} ساعة ${toArabicDigits(m % 60)} دقيقة`;
    },
    lastHeard: (when: string) => `آخر استماع ${when}`,
    neverHeard: 'لم يستمع بعد',
    hymnsPlayed: (n: number, of: number) => `شغّل ${toArabicDigits(n)} من ${toArabicDigits(of)} ألحان`,
    timesPlayed: (n: number) => `${toArabicDigits(n)}×`,
    learntMark: '✓ تعلّمه',
    removeStudent: 'أزله من الفصل',
    removeStudentSure: (name: string) => `إزالة ${name} من قائمة الفصل؟ إن كان الفصل ما زال عنده، يعود عندما يستمع مرة أخرى.`,
    couldNotLoad: 'تعذّر الوصول إلى copticpsalmody.com لعرض الطلاب.',
    sharedWithTeacher: 'اسمك ومدة استماعك لهذه الألحان تُرسل إلى معلّمك.',
    ago: (ms: number) => {
      const min = Math.round(ms / 60000);
      if (min < 2) return 'الآن';
      if (min < 60) return `منذ ${toArabicDigits(min)} دقيقة`;
      const h = Math.round(min / 60);
      if (h < 24) return `منذ ${toArabicDigits(h)} ساعة`;
      const d = Math.round(h / 24);
      return d === 1 ? 'أمس' : `منذ ${toArabicDigits(d)} يوم`;
    },
    // A hymn's ⋯ menu
    addToClassroom: '🎓 أضف إلى فصل',
    makeOne: '+ أنشئ فصلًا',
    // Class codes
    codeTitle: 'رمز الفصل',
    getCode: 'احصل على رمز للفصل',
    codeHint: 'يكتبه الطلاب في «تعلّم» › الفصل › انضم برمز. الألحان التي تضيفها لاحقًا تصلهم عن طريق الرمز تلقائيًا.',
    gettingCode: 'جارٍ الحصول على رمز…',
    shareCode: '↗ أرسل الرمز',
    codeInvite: (name: string, teacher: string, code: string, url: string) =>
      `انضم إلى فصلي «${name}»${teacher ? ` (${teacher})` : ''} في تطبيق التسبحة القبطية: افتح «تعلّم» › الفصل › انضم برمز واكتب ${code}، أو افتح هذا الرابط:\n${url}`,
    noInternet: 'تعذّر الوصول إلى copticpsalmody.com. تأكد من الإنترنت وحاول مرة أخرى.',
    synced: '✓ محدَّث',
    syncing: 'جارٍ تحديث الرمز…',
    syncFailed: 'الرمز لم يُحدَّث بعد: تأكد من الإنترنت.',
    tryAgain: 'اضغط لإعادة المحاولة.',
    copied: 'تم النسخ. الصقه في رسالة لإرساله.',
    joinWithCode: 'انضم برمز',
    codePlaceholder: 'رمز الفصل (مثل K7M 4QP)',
    joinCode: 'انضم',
    badCode: 'رمز الفصل ٦ حروف وأرقام.',
    codeMissing: 'لا يوجد فصل بهذا الرمز. تأكد منه مع معلّمك.',
    loading: 'جارٍ فتح الفصل…',
    noHymnsYet: 'لم تُضف ألحان بعد. افتح هذا الفصل مرة أخرى لاحقًا.',
};
export const classroomWords: Record<AppLanguage, typeof en> = { en, ar };

export const createClassroomStyles = (colors: AlhanPalette) =>
  StyleSheet.create({
    hint: { fontSize: 14, lineHeight: 20, color: colors.muted, marginBottom: 12 },
    group: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
      marginBottom: 10,
    },
    form: { padding: 12, gap: 10 },
    row: { alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 10, paddingHorizontal: 16 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    pressed: { backgroundColor: colors.surfacePressed },
    name: { fontSize: 17, fontWeight: '600', color: colors.text },
    sub: { fontSize: 13, color: colors.muted, marginTop: 2 },
    // The app's control buttons grow to share a row; on these pages they stand one under another
    button: { flexGrow: 0, flexBasis: 'auto', paddingVertical: 10 },
    studentTime: { fontSize: 16, fontWeight: '700', color: colors.gold, fontVariant: ['tabular-nums'] },
    code: { fontSize: 36, fontWeight: '700', letterSpacing: 4, color: colors.gold, textAlign: 'center', fontVariant: ['tabular-nums'] },
    danger: { fontSize: 15, fontWeight: '600', color: colors.fast },
  });
