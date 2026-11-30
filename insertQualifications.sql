INSERT INTO Qualifications_Category (Category_Name, Level) VALUES
('Doctorate', 'Level 8'),
('Master', 'Level 7'),
('Professional Certification', 'Level 6');

-- Resolve staff IDs by stable usernames; never assume AUTOINCREMENT values.
INSERT INTO Qualifications (Title, Organization, Obtained_DT, Holder_Staff_ID, Qualification_Type_ID) VALUES
-- Staff 1: Alex Wong (Staff_ID: 2)
('Ph.D. in Computer Science', 'The University of Hong Kong', '2015-06-15', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='alexwong'), 1),
('Certified Information Systems Security Professional (CISSP)', 'ISC2', '2018-11-20', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='alexwong'), 3),

-- Staff 2: Prof. Sarah Lee (Staff_ID: 3)
('Ph.D. in Artificial Intelligence', 'Stanford University', '2012-05-20', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='sarahlee'), 1),
('M.Sc. in Computer Science', 'The Chinese University of Hong Kong', '2008-07-10', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='sarahlee'), 2),

-- Staff 3: Dr. David Cheung (Staff_ID: 4)
('Ph.D. in Business Administration', 'London Business School', '2010-09-30', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='davidcheung'), 1),
('Chartered Financial Analyst (CFA)', 'CFA Institute', '2013-08-12', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='davidcheung'), 3),

-- Staff 4: Dr. Emily Chan (Staff_ID: 5)
('Ph.D. in Applied Mathematics', 'Oxford University', '2017-07-04', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='emilychan'), 1),
('M.Sc. in Statistics', 'The Hong Kong University of Science and Technology', '2013-11-15', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='emilychan'), 2),

-- Staff 5: Prof. Michael Wong (Staff_ID: 6)
('Ph.D. in Software Engineering', 'Massachusetts Institute of Technology', '2005-06-01', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='michaelwong'), 1),
('AWS Certified Solutions Architect - Professional', 'Amazon Web Services', '2019-03-22', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='michaelwong'), 3),

-- Staff 6: Dr. Karen Ho (Staff_ID: 7)
('Ph.D. in Marketing', 'National University of Singapore', '2018-12-18', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='karenho'), 1),
('Certified Digital Marketing Professional', 'Digital Marketing Institute', '2020-04-10', (SELECT s.Staff_ID FROM Staffs s JOIN Accounts a ON a.User_ID=s.User_ID WHERE a.Username='karenho'), 3);