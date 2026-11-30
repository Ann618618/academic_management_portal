export const PASSING_GRADES = ['A+','A','A-','B+','B','B-','C+','C','C-','D'];
export function hasPassed(grade) {
  return typeof grade === 'string' && PASSING_GRADES.includes(grade.trim().toUpperCase());
}
export function degreeProgress(syllabus, enrolledCourses) {
  const map=new Map(enrolledCourses.map(course=>[course.Course_Code,course]));
  const takenSyllabusCourses=[],remainingSyllabusCourses=[];
  let totalEarnedCredits=0;
  for(const course of syllabus) {
    const enrolled=map.get(course.Course_Code);
    if(enrolled) takenSyllabusCourses.push({...course,...enrolled});
    if(enrolled && hasPassed(enrolled.Grade)) totalEarnedCredits+=Number(course.Credits);
    else if(!enrolled || enrolled.Grade) remainingSyllabusCourses.push(course);
  }
  return {takenSyllabusCourses,remainingSyllabusCourses,totalEarnedCredits};
}
