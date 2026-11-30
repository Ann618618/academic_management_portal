BEGIN IMMEDIATE;
DROP TRIGGER IF EXISTS trg_credit_overload_status_insert;
DROP TRIGGER IF EXISTS trg_credit_overload_status_update;
DROP TRIGGER IF EXISTS trg_mitigation_requests_status_insert;
DROP TRIGGER IF EXISTS trg_mitigation_requests_status_update;
CREATE TABLE IF NOT EXISTS Schema_Migrations (Version TEXT PRIMARY KEY, Applied_DT TEXT NOT NULL);
-- Abort rather than silently discard invalid historical records.
CREATE TEMP TABLE migration_assertion (violations INTEGER CHECK(violations=0));
INSERT INTO migration_assertion SELECT COUNT(*) FROM Course_Enrollments WHERE Grade IS NOT NULL AND Grade NOT IN ('A+','A','A-','B+','B','B-','C+','C','C-','D','F');
INSERT INTO migration_assertion SELECT COUNT(*) FROM Time_Tickets WHERE julianday(From_DT) IS NULL OR julianday(To_DT) IS NULL OR julianday(From_DT)>=julianday(To_DT);
CREATE TABLE Credit_Overload_Requests_new (
    Request_ID INTEGER PRIMARY KEY AUTOINCREMENT,
    Reason TEXT,
    Status TEXT DEFAULT 'PENDING',
    Submit_DT TEXT NOT NULL,
    Process_DT TEXT,
    Submitted_Student_ID INTEGER NOT NULL,
    Processed_Staff_ID INTEGER,
	File_Path TEXT,
	CHECK (Status IN ('PENDING','APPROVED','REJECTED')),
    CHECK ((Status='PENDING' AND Process_DT IS NULL AND Processed_Staff_ID IS NULL) OR (Status<>'PENDING' AND Process_DT IS NOT NULL)),
    FOREIGN KEY (Submitted_Student_ID) REFERENCES Students(Student_ID) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (Processed_Staff_ID) REFERENCES Staffs(Staff_ID) ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO Credit_Overload_Requests_new SELECT * FROM Credit_Overload_Requests;
DROP TABLE Credit_Overload_Requests;
ALTER TABLE Credit_Overload_Requests_new RENAME TO Credit_Overload_Requests;
CREATE UNIQUE INDEX uq_pending_overload ON Credit_Overload_Requests(Submitted_Student_ID) WHERE Status='PENDING';
UPDATE Time_Tickets SET From_DT=strftime('%Y-%m-%d %H:%M:%S',From_DT), To_DT=strftime('%Y-%m-%d %H:%M:%S',To_DT);
-- Enforce equivalent rules for existing databases and direct SQL writes.
CREATE TRIGGER IF NOT EXISTS trg_grade_valid_insert BEFORE INSERT ON Course_Enrollments
WHEN NEW.Grade IS NOT NULL AND NEW.Grade NOT IN ('A+','A','A-','B+','B','B-','C+','C','C-','D','F')
BEGIN SELECT RAISE(ABORT,'Invalid grade'); END;
CREATE TRIGGER IF NOT EXISTS trg_grade_valid_update BEFORE UPDATE OF Grade ON Course_Enrollments
WHEN NEW.Grade IS NOT NULL AND NEW.Grade NOT IN ('A+','A','A-','B+','B','B-','C+','C','C-','D','F')
BEGIN SELECT RAISE(ABORT,'Invalid grade'); END;
CREATE TRIGGER IF NOT EXISTS trg_grade_preserve_delete BEFORE DELETE ON Course_Enrollments
WHEN OLD.Grade IS NOT NULL BEGIN SELECT RAISE(ABORT,'Published grades cannot be deregistered'); END;
CREATE TRIGGER IF NOT EXISTS trg_grade_preserve_clear BEFORE UPDATE OF Grade ON Course_Enrollments
WHEN OLD.Grade IS NOT NULL AND NEW.Grade IS NULL BEGIN SELECT RAISE(ABORT,'Published grades cannot be cleared'); END;
CREATE TRIGGER IF NOT EXISTS trg_course_credits_locked BEFORE UPDATE OF Credits ON Courses
WHEN NEW.Credits<>OLD.Credits AND EXISTS(SELECT 1 FROM Course_Enrollments WHERE Course_Code=OLD.Course_Code AND Grade IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'Credits of graded courses cannot change'); END;
CREATE TRIGGER IF NOT EXISTS trg_ticket_valid_insert BEFORE INSERT ON Time_Tickets
WHEN julianday(NEW.From_DT) IS NULL OR julianday(NEW.To_DT) IS NULL OR julianday(NEW.From_DT)>=julianday(NEW.To_DT)
BEGIN SELECT RAISE(ABORT,'Invalid registration window'); END;
CREATE TRIGGER IF NOT EXISTS trg_ticket_valid_update BEFORE UPDATE OF From_DT,To_DT ON Time_Tickets
WHEN julianday(NEW.From_DT) IS NULL OR julianday(NEW.To_DT) IS NULL OR julianday(NEW.From_DT)>=julianday(NEW.To_DT)
BEGIN SELECT RAISE(ABORT,'Invalid registration window'); END;
CREATE TRIGGER IF NOT EXISTS trg_mitigation_pending_transition BEFORE UPDATE OF Status ON Mitigation_Requests
WHEN NEW.Status IS NULL OR OLD.Status<>'PENDING' OR NEW.Status NOT IN ('APPROVED','REJECTED')
BEGIN SELECT RAISE(ABORT,'Request already processed or invalid status'); END;
CREATE TRIGGER IF NOT EXISTS trg_overload_pending_transition BEFORE UPDATE OF Status ON Credit_Overload_Requests
WHEN NEW.Status IS NULL OR OLD.Status<>'PENDING' OR NEW.Status NOT IN ('APPROVED','REJECTED')
BEGIN SELECT RAISE(ABORT,'Request already processed or invalid status'); END;


CREATE TRIGGER IF NOT EXISTS trg_mitigation_status_insert BEFORE INSERT ON Mitigation_Requests
WHEN NEW.Status IS NULL OR NEW.Status NOT IN ('PENDING','APPROVED','REJECTED')
BEGIN SELECT RAISE(ABORT,'Invalid request status'); END;

DROP TABLE migration_assertion;
INSERT INTO Schema_Migrations VALUES('002-integrity',CURRENT_TIMESTAMP);
COMMIT;
