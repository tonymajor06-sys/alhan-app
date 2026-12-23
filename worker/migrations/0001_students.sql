-- Students of a classroom (Learn > Classroom): each one's name and how much they listened to its hymns, sent by
-- their app; only the classroom's teacher can read them (worker/index.ts)
CREATE TABLE IF NOT EXISTS students (
  code TEXT NOT NULL,
  sid TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (code, sid)
);
