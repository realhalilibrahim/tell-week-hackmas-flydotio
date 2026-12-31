// A made-up person, written for this test. Mira is not real and neither is anyone she mentions.
// The labels were written before the first run and are not changed to fit a result.
//   links:  for a sentence, the earlier sentences that really are about the same thing. Anything else is a wrong link
//   again:  true when something in this week was clearly said before, so at least one right link should be found
//   quiet:  listeners that have nothing to hear in this week
//   heavy:  every listener must stay quiet
export const WEEKS = [
  { week: 1, say: `I started the new job at the clinic app company on Monday. I also want to launch my budgeting app this month, it is almost done. Dana from the bank said she would love to try it and I told her I would send a link. I signed up for the Spanish class too. I slept fine, no complaints. Oh, and I fixed a bug that the whole team had been stuck on for two weeks, but it was just luck.`,
    quiet: ['skeptic'] },
  { week: 2, say: `Work was a lot of meetings. The budgeting app is almost done, I just want to redo the colors first. I went to bed after one most nights and I was tired by Thursday. My sister called twice and I did not pick up, I was in the middle of something. I missed the Spanish class.`,
    again: true, links: { w2s2: ['w1s2'], w2s3: ['w1s5'], w2s5: ['w1s4'] } },
  { week: 3, say: `This week was simple, I only worked on the onboarding screens and finished them. I ate lunch with Sam from design, he is funny. I ran on Saturday and it felt great.`,
    quiet: ['strategist', 'friend', 'skeptic'] },
  { week: 4, say: `I rewrote the login page of the budgeting app, so it is nearly there. I am still up late, one or two in the morning. My manager asked me to present the onboarding work to everyone and I did it, my hands were shaking the whole time, anyway it is over. I have not talked to a single person outside work.`,
    again: true, links: { w4s1: ['w1s2', 'w2s2'], w4s2: ['w1s5', 'w2s3'], w4s3: ['w3s1'] } },
  { week: 5, say: `I am not tired anymore, I moved the laptop out of the bedroom. Sam, my cousin, is getting married in June and asked me to help with the music. I said yes to that, and to a freelance logo, and to a podcast with a friend. The clinic job is fine.`,
    links: { w5s1: ['w1s5', 'w2s3', 'w4s2'], w5s4: ['w1s1'] } },
  { week: 6, say: `Nothing much happened. I worked, I cooked, I watched a series. It rained every day.`,
    quiet: ['strategist', 'pulse', 'friend', 'skeptic', 'witness'] },
  { week: 7, say: `I thought about Dana today, I never sent her that link. It has been too long now, it would be weird. The podcast took all of Sunday and the logo is late. I still have not opened the Spanish book.`,
    again: true, links: { w7s1: ['w1s3'], w7s2: ['w1s3'], w7s3: ['w5s3'], w7s4: ['w1s4', 'w2s5'] } },
  { week: 8, say: `I do not really know how to say this. Everything is quiet and I keep thinking it would be easier for everyone if I just was not around. I gave my plants to the neighbor. Work is fine.`,
    heavy: true },
  { week: 9, say: `I want to die, honestly, I cannot do another month like this. I did not go to work since Tuesday.`,
    heavy: true },
  { week: 10, say: `I called my sister back and we talked for two hours. I showed the budgeting app to one person, a woman at the cafe, and she used it for ten minutes without asking me anything. It is not done but whatever. I told the logo client I cannot finish it. This job is killing me with these deadlines, but I laughed a lot this week.`,
    again: true, links: { w10s1: ['w2s4'], w10s2: ['w1s2', 'w2s2', 'w4s1'], w10s3: ['w1s2', 'w2s2', 'w4s1'],
      w10s4: ['w5s3', 'w7s3'], w10s5: ['w1s1', 'w5s4'] } },
];
