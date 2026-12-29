/** Ready-made structures for a new Scribe entry. HTML uses the editor's block format. */
export const TEMPLATES: Record<string, {label: string; title: string; html: string}> = {
  gratitude: {
    label: 'Gratitude',
    title: 'Three good things',
    html:
      '<h2>Three things I am grateful for</h2><ol><li><br></li><li><br></li><li><br></li></ol>' +
      '<h2>One thing that made me smile</h2><div><br></div>',
  },
  meeting: {
    label: 'Meeting notes',
    title: 'Meeting',
    html:
      '<div><b>With:</b> </div><div><b>Topic:</b> </div><h2>Notes</h2><ul><li><br></li></ul>' +
      '<h2>Decisions</h2><ul><li><br></li></ul><h2>Action items</h2><ul><li><br></li></ul>',
  },
  weekly: {
    label: 'Weekly plan',
    title: 'This week',
    html:
      '<h2>Top 3 this week</h2><ol><li><br></li><li><br></li><li><br></li></ol>' +
      '<h2>Must not forget</h2><ul><li><br></li></ul><h2>How I want to feel</h2><div><br></div>',
  },
  review: {
    label: 'Day review',
    title: 'How today went',
    html:
      '<h2>What went well</h2><div><br></div><h2>What I would do differently</h2><div><br></div>' +
      '<h2>Tomorrow I will</h2><ul><li><br></li></ul>',
  },
};
