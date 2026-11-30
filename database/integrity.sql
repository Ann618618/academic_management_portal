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
