export const categories=['Water supply','Roads','Sanitation','Streetlights','Electricity','Other'];
export const statuses=['Pending','In Progress','Resolved'];
export const currency=n=>'₹'+Number(n||0).toLocaleString('en-IN');
export const wardName=i=>'Ward '+String(i).padStart(2,'0');
