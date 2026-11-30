-- Synthetic, repeatable workflow data for a newly initialized demo database.
INSERT INTO Programmes(Programme_Code,Title,Credits_Required,Status,DID)
VALUES('DEMO-CS','Computer Science Demo',18,'ACTIVE',1);
INSERT INTO Major_Programmes(Programme_Code,Normative_Duration_Years,Max_Duration_Years,Degree_Awarded)
VALUES('DEMO-CS',4,6,'BSc');
INSERT INTO Programme_Major_Enrollments(Student_ID,Programme_Code,Enroll_DT)
SELECT s.Student_ID,'DEMO-CS',CURRENT_DATE FROM Students s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='tmchan';
INSERT INTO Major_Programmes_Courses(Programme_Code,Course_Code)
SELECT 'DEMO-CS',Course_Code FROM Courses WHERE Offered_DID=1;
INSERT INTO Teach(Staff_ID,Course_Code)
SELECT s.Staff_ID,c.Course_Code FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID CROSS JOIN Courses c WHERE a.Username='alexwong' AND c.Offered_DID=1;
-- A current 14-day window is generated at initialization, not hard-coded to a term.
INSERT INTO Time_Tickets(From_DT,To_DT,Holder_Student_ID,Issued_DT,Issued_Staff_ID)
SELECT datetime('now','-1 day'),datetime('now','+14 days'),s.Student_ID,CURRENT_TIMESTAMP,
 (SELECT st.Staff_ID FROM Staffs st JOIN Accounts a ON a.User_ID=st.User_ID WHERE a.Username='alexwong')
FROM Students s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='tmchan';
