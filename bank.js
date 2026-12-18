// Bank soal offline. Format soal: [kategori, kalimat, koreksi (null = kalimat sudah benar; array = beberapa jawaban diterima), penjelasan]
window.CATS = {
  sva:  'Subject–verb agreement',
  aux:  'Auxiliary verbs',
  vf:   'Verb tenses & forms',
  prep: 'Prepositions',
  wf:   'Word formation',
  art:  'Articles & determiners',
  ss:   'Sentence structure',
  cx:   'Complex constructions'
};

window.DIAG = [
  ['aux', 'My English always been my weakest subject at school.', 'My English has always been my weakest subject at school.', 'Present perfect needs the auxiliary "has/have" + past participle. "Been" cannot work alone as the main verb.'],
  ['sva', 'The number of startups that offer AI services have grown rapidly.', 'The number of startups that offer AI services has grown rapidly.', 'The head noun is "the number", which is singular. "Startups" and "AI services" are inside the "of" phrase and the relative clause.'],
  ['vf', 'AI is supposed to make our work easier, not harder.', null, 'Correct. "Be supposed to + base verb" means something is expected or intended.'],
  ['prep', 'Many students are becoming more dependent to AI tools.', 'Many students are becoming more dependent on AI tools.', '"Dependent" always takes "on" (dependent on, depend on, reliance on).'],
  ['art', 'The sustainability has become a priority for many companies.', 'Sustainability has become a priority for many companies.', 'Abstract uncountable nouns used in a general sense take no article.'],
  ['vf', 'If the team had tested the product earlier, they would avoid the launch delay.', 'If the team had tested the product earlier, they would have avoided the launch delay.', 'Third conditional (unreal past): if + past perfect, would have + past participle.'],
  ['sva', 'Neither the manager nor the interns were aware of the deadline change.', null, 'Correct. With "neither... nor", the verb agrees with the nearer subject ("the interns", plural).'],
  ['ss', 'Although the data was limited, but the findings were still useful.', 'Although the data was limited, the findings were still useful.', '"Although" already links the two clauses. Adding "but" doubles the connector.'],
  ['prep', 'We discussed about the new pricing strategy with our mentor.', 'We discussed the new pricing strategy with our mentor.', '"Discuss" takes a direct object. No preposition (but: "a discussion about").'],
  ['wf', 'Researchers need to be more carefully when interpreting survey data.', 'Researchers need to be more careful when interpreting survey data.', 'After "be", use an adjective (careful), not an adverb (carefully).'],
  ['art', 'She is an university lecturer who specialises in data ethics.', 'She is a university lecturer who specialises in data ethics.', '"A/an" follows sound, not spelling. "University" starts with a /j/ sound, so it takes "a".'],
  ['cx', 'Not only did the campaign increase sign-ups, but it also improved retention.', null, 'Correct. After "Not only" at the start, the auxiliary comes before the subject (did the campaign).'],
  ['vf', 'I am working on this proposal since Monday.', 'I have been working on this proposal since Monday.', 'An action that started in the past and continues now, with "since", needs present perfect (continuous).'],
  ['prep', 'She is responsible for managing partnerships with universities.', null, 'Correct. "Responsible for + -ing".'],
  ['ss', 'The team which I joined it last year works on climate projects.', 'The team which I joined last year works on climate projects.', 'In a relative clause, "which" already replaces the object. Do not repeat it with "it".'],
  ['aux', 'Does the new feature works on older phones?', 'Does the new feature work on older phones?', 'After "does", the main verb goes back to the base form. Only one verb carries the tense.'],
  ['wf', 'Her explanation was clear and highly persuasive.', null, 'Correct. "Highly" (adverb) modifies the adjective "persuasive".'],
  ['cx', 'Hardly the meeting had started when the power went out.', 'Hardly had the meeting started when the power went out.', 'After "Hardly" at the start, invert: auxiliary + subject (had the meeting started).'],
  ['art', 'The results of the survey were shared with all participants.', null, 'Correct. "The results" are specific (of the survey), so "the" is right.'],
  ['cx', 'Had I known about the deadline, I would have applied earlier.', null, 'Correct. "Had I known" = "If I had known" (inverted third conditional).']
];

window.BANK = [
  // Subject–verb agreement
  ['sva', 'Each of the proposals were reviewed by two mentors.', 'Each of the proposals was reviewed by two mentors.', '"Each" is singular, so it takes "was".'],
  ['sva', 'One of the biggest challenges in remote teams are communication.', 'One of the biggest challenges in remote teams is communication.', 'The subject is "one", not "challenges".'],
  ['sva', 'There is many reasons why startups fail in their first year.', 'There are many reasons why startups fail in their first year.', 'After "there", the verb agrees with the noun that follows ("many reasons", plural).'],
  ['sva', 'Everyone in the workshop have submitted their reflection.', 'Everyone in the workshop has submitted their reflection.', '"Everyone" is grammatically singular, even though "their" is used after it.'],
  ['sva', 'The list of requirements for the grant are quite long.', 'The list of requirements for the grant is quite long.', 'The head noun is "the list" (singular).'],
  ['sva', 'Social media platforms has changed how young people search for jobs.', 'Social media platforms have changed how young people search for jobs.', '"Platforms" is plural, so "have".'],
  ['sva', 'A number of participants has asked for the slides.', 'A number of participants have asked for the slides.', '"A number of" means "many", so the verb is plural. ("The number of" is singular.)'],
  ['sva', 'The data from the pilot study suggest that users prefer shorter onboarding.', null, 'Correct. In academic English "data" is often plural ("the data suggest"). "The data suggests" is also accepted.'],
  ['sva', 'The team leader, along with three analysts, is presenting the findings.', null, 'Correct. "Along with..." is extra information; the subject is "the team leader" (singular).'],
  ['sva', 'Mathematics is often seen as a barrier for students entering engineering.', null, 'Correct. Subjects like mathematics, economics and physics take a singular verb.'],
  ['sva', 'Two years is a long time to wait for funding.', null, 'Correct. A period of time treated as one amount takes a singular verb.'],
  ['sva', 'The committee has not yet reached a decision.', null, 'Correct. A collective noun acting as one unit usually takes a singular verb.'],
  ['sva', 'The quality of the answers depend on the prompt.', 'The quality of the answers depends on the prompt.', 'The subject is "the quality" (singular), not "the answers".'],

  // Auxiliary verbs
  ['aux', "She don't usually reply to emails on weekends.", "She doesn't usually reply to emails on weekends.", 'Third person singular needs "doesn\'t".'],
  ['aux', 'I been working on this project for six months.', 'I have been working on this project for six months.', 'Present perfect continuous: have/has + been + -ing. The auxiliary cannot be dropped.'],
  ['aux', 'Did you finished the report yesterday?', 'Did you finish the report yesterday?', 'After "did", use the base verb. The past tense is already in "did".'],
  ['aux', 'The survey has being running for two weeks.', 'The survey has been running for two weeks.', 'After "has", use the past participle "been", not "being".'],
  ['aux', 'He can speaks three languages fluently.', 'He can speak three languages fluently.', 'After a modal (can, should, must), use the base verb.'],
  ['aux', 'What does this graph shows?', 'What does this graph show?', 'After "does", use the base verb.'],
  ['aux', 'We was told to submit everything by Friday.', 'We were told to submit everything by Friday.', '"We" takes "were".'],
  ['aux', 'I am agree with your point about data privacy.', 'I agree with your point about data privacy.', '"Agree" is a verb, not an adjective, so it does not need "am".'],
  ['aux', "They haven't decided yet which platform to use.", null, 'Correct. Present perfect negative: haven\'t + past participle.'],
  ['aux', 'The findings will be presented at the conference next week.', null, 'Correct. Future passive: will be + past participle.'],
  ['aux', "Why didn't anyone tell me about the change?", null, 'Correct. "Didn\'t" + base verb "tell".'],
  ['aux', 'This app has been downloaded more than ten thousand times.', null, 'Correct. Present perfect passive: has been + past participle.'],
  ['aux', "It doesn't matter how long it takes.", null, 'Correct.'],

  // Verb tenses & forms
  ['vf', 'The new feature is expected launch next month.', 'The new feature is expected to launch next month.', '"Be expected to + base verb".'],
  ['vf', 'AI supposes to reduce repetitive tasks.', 'AI is supposed to reduce repetitive tasks.', '"Be supposed to" is a fixed pattern. "Suppose" alone means "think/assume".'],
  ['vf', 'I have met the client yesterday.', 'I met the client yesterday.', 'With a finished time ("yesterday"), use past simple, not present perfect.'],
  ['vf', 'By the time we arrived, the presentation already started.', 'By the time we arrived, the presentation had already started.', 'The earlier of two past actions uses past perfect.'],
  ['vf', 'She suggested to use a different survey tool.', 'She suggested using a different survey tool.', '"Suggest" is followed by -ing (or "that + clause"), not "to".'],
  ['vf', 'We avoid to make promises we cannot keep.', 'We avoid making promises we cannot keep.', '"Avoid" is followed by -ing.'],
  ['vf', "I'm used to work under tight deadlines.", "I'm used to working under tight deadlines.", 'In "be used to", "to" is a preposition, so it takes -ing.'],
  ['vf', 'He made me to rewrite the introduction.', 'He made me rewrite the introduction.', '"Make + object + base verb" (no "to").'],
  ['vf', 'If it will rain tomorrow, the event will move indoors.', 'If it rains tomorrow, the event will move indoors.', 'In a real future condition, the if-clause uses present simple.'],
  ['vf', 'The proposal was wrote in two days.', 'The proposal was written in two days.', 'Passive needs the past participle "written", not past simple "wrote".'],
  ['vf', 'When I was in university, I used to study late every night.', null, 'Correct. "Used to + base verb" for past habits.'],
  ['vf', 'If I were the manager, I would change the onboarding process.', null, 'Correct. Second conditional (unreal present): if + past, would + base.'],
  ['vf', 'The company has grown a lot since it was founded in 2019.', null, 'Correct. Present perfect for change up to now; past simple for the finished point (2019).'],
  ['vf', 'Next year, I will have worked in this field for five years.', null, 'Correct. Future perfect: will have + past participle.'],

  // Prepositions
  ['prep', 'She is good in analysing data.', ['She is good at analysing data.', 'She is good at analyzing data.'], '"Good at + -ing".'],
  ['prep', 'The workshop will be held on March.', 'The workshop will be held in March.', 'Months take "in"; days take "on"; clock times take "at".'],
  ['prep', "We need to reply the client's email today.", "We need to reply to the client's email today.", '"Reply to" something/someone.'],
  ['prep', 'The price of the subscription depends from the number of users.', 'The price of the subscription depends on the number of users.', '"Depend on".'],
  ['prep', "I'm interested about market research roles.", "I'm interested in market research roles.", '"Interested in".'],
  ['prep', 'He arrived to Jakarta late at night.', 'He arrived in Jakarta late at night.', '"Arrive in" a city/country, "arrive at" a building/place. Never "arrive to".'],
  ['prep', 'She has been working here since three years.', 'She has been working here for three years.', '"For" + a period of time; "since" + a starting point.'],
  ['prep', 'Please contact with the coordinator if you have questions.', 'Please contact the coordinator if you have questions.', '"Contact" takes a direct object (but: "get in touch with").'],
  ['prep', 'Despite of the delay, the launch went smoothly.', 'Despite the delay, the launch went smoothly.', '"Despite" never takes "of". ("In spite of" does.)'],
  ['prep', 'The team is capable of delivering the project on time.', null, 'Correct. "Capable of + -ing".'],
  ['prep', 'There has been a sharp increase in demand for AI tools.', null, 'Correct. "An increase in" something.'],
  ['prep', 'We should focus on the users who are most likely to pay.', null, 'Correct. "Focus on".'],
  ['prep', 'The decision was based on feedback from fifty users.', null, 'Correct. "Based on".'],
  ['prep', 'The meeting is at 3 p.m. on Friday.', null, 'Correct. "At" for clock time, "on" for days.'],

  // Word formation
  ['wf', 'The more depending we are on AI, the less we practise thinking.', 'The more dependent we are on AI, the less we practise thinking.', 'After "be", use the adjective "dependent" (on).'],
  ['wf', 'Her presentation was very inform and clear.', 'Her presentation was very informative and clear.', '"Inform" is a verb. After "was very" you need an adjective: "informative".'],
  ['wf', 'The project faced many difficult during the pilot phase.', 'The project faced many difficulties during the pilot phase.', 'After "many", you need a plural noun: "difficulties".'],
  ['wf', 'This strategy is not economic sustainable in the long term.', 'This strategy is not economically sustainable in the long term.', 'An adverb ("economically") modifies an adjective ("sustainable").'],
  ['wf', 'The new policy had a significant affect on user retention.', 'The new policy had a significant effect on user retention.', '"Effect" is the noun; "affect" is usually the verb.'],
  ['wf', 'We need to analysis the survey results before Friday.', ['We need to analyse the survey results before Friday.', 'We need to analyze the survey results before Friday.'], '"Analysis" is a noun. After "to", use the verb "analyse/analyze".'],
  ['wf', 'She gave a very convince argument for the new pricing model.', 'She gave a very convincing argument for the new pricing model.', 'Before a noun you need an adjective: "convincing".'],
  ['wf', 'Effective communicate is essential in cross-sector partnerships.', 'Effective communication is essential in cross-sector partnerships.', 'After an adjective ("effective"), you need a noun: "communication".'],
  ['wf', 'The findings were surprisingly consistent across all regions.', null, 'Correct. Adverb "surprisingly" + adjective "consistent".'],
  ['wf', 'Customer satisfaction increased significantly after the redesign.', null, 'Correct. Adverb "significantly" modifies the verb "increased".'],
  ['wf', 'The lack of transparency led to widespread distrust.', null, 'Correct.'],
  ['wf', 'The app is easy to use, even for beginners.', null, 'Correct.'],
  ['wf', 'They were unable to reach an agreement.', null, 'Correct.'],

  // Articles & determiners
  ['art', 'I read a interesting article about green hydrogen.', 'I read an interesting article about green hydrogen.', '"Interesting" starts with a vowel sound, so "an".'],
  ['art', 'The artificial intelligence is changing how we work.', 'Artificial intelligence is changing how we work.', 'A general uncountable concept takes no article.'],
  ['art', 'He is one of best analysts in the company.', 'He is one of the best analysts in the company.', 'Superlatives need "the": "one of the best".'],
  ['art', 'We had a meeting with an university partner.', 'We had a meeting with a university partner.', '"University" starts with a /j/ sound, so "a".'],
  ['art', 'Most of the participants found session useful.', 'Most of the participants found the session useful.', 'A singular countable noun needs a determiner. Here the session is specific, so "the".'],
  ['art', 'I have a lot of works to finish today.', 'I have a lot of work to finish today.', '"Work" (tasks) is uncountable: no plural.'],
  ['art', 'She gave me an useful advice.', ['She gave me useful advice.', 'She gave me some useful advice.', 'She gave me a useful piece of advice.', 'She gave me a piece of useful advice.'], '"Advice" is uncountable, so no "a/an". ("Useful" also starts with /j/, so it would be "a", not "an".)'],
  ['art', 'Information we collected was not enough to draw conclusions.', 'The information we collected was not enough to draw conclusions.', 'Specific information (the information we collected) needs "the".'],
  ['art', 'Many research show that sleep affects memory.', ['Much research shows that sleep affects memory.', 'Many studies show that sleep affects memory.'], '"Research" is uncountable: use "much research shows" or "many studies show".'],
  ['art', 'She wants to become an entrepreneur in the education sector.', null, 'Correct.'],
  ['art', 'The Indonesian government has announced a new energy policy.', null, 'Correct.'],
  ['art', 'An hour is not enough to cover the whole topic.', null, 'Correct. "Hour" starts with a vowel sound (silent h), so "an".'],
  ['art', 'The internet has made learning more accessible.', null, 'Correct. "The internet" is a fixed expression.'],

  // Sentence structure
  ['ss', 'Because the budget was small, so we focused on organic channels.', ['Because the budget was small, we focused on organic channels.', 'The budget was small, so we focused on organic channels.'], 'Use one connector: "because" OR "so", not both.'],
  ['ss', 'The users who signed up last month they rarely came back.', 'The users who signed up last month rarely came back.', 'Do not repeat the subject with a pronoun ("they").'],
  ['ss', "I don't know what does the client want.", "I don't know what the client wants.", 'An indirect question uses statement word order: subject + verb.'],
  ['ss', 'The workshop was successful, many lecturers asked for a follow-up session.', ['The workshop was successful; many lecturers asked for a follow-up session.', 'The workshop was successful. Many lecturers asked for a follow-up session.', 'The workshop was successful, and many lecturers asked for a follow-up session.', 'The workshop was successful, so many lecturers asked for a follow-up session.'], 'A comma cannot join two complete sentences (comma splice). Use a full stop, a semicolon, or a connector.'],
  ['ss', 'Can you tell me where is the meeting room?', 'Can you tell me where the meeting room is?', 'Indirect question: statement order (the meeting room is).'],
  ['ss', 'Walking into the office, the lights were off.', ['When I walked into the office, the lights were off.', 'Walking into the office, I noticed that the lights were off.', 'Walking into the office, I noticed the lights were off.'], 'Dangling modifier: the lights were not walking. The subject after the comma must be the person doing the action.'],
  ['ss', 'Is important to validate the problem before building the product.', 'It is important to validate the problem before building the product.', 'English sentences need a subject. Use the dummy subject "it".'],
  ['ss', 'There are many students they cannot afford paid tools.', 'There are many students who cannot afford paid tools.', 'Use a relative pronoun ("who") to connect the clause, not "they".'],
  ['ss', 'Even though the product is cheaper, users still prefer the competitor.', null, 'Correct. One connector ("even though"), two clauses.'],
  ['ss', 'Whether we launch in January depends on the funding.', null, 'Correct. A "whether" clause can be the subject.'],
  ['ss', 'Having finished the analysis, she sent the report to her manager.', null, 'Correct. "She" is the one who finished the analysis.'],
  ['ss', 'The goal of this study is to identify the factors that influence adoption.', null, 'Correct.'],

  // Complex constructions
  ['cx', 'Not only the app is cheaper, but it is also faster.', 'Not only is the app cheaper, but it is also faster.', 'After "Not only" at the start, invert: is + the app.'],
  ['cx', 'Rarely we see such strong results in a pilot.', 'Rarely do we see such strong results in a pilot.', 'After "Rarely" at the start, invert with "do/does/did".'],
  ['cx', 'If I would have known, I would have helped.', 'If I had known, I would have helped.', 'The if-clause uses past perfect, not "would have".'],
  ['cx', "It's time we start taking user feedback seriously.", ["It's time we started taking user feedback seriously.", "It's time to start taking user feedback seriously."], '"It\'s time + subject + past simple" (or "It\'s time to + base verb").'],
  ['cx', 'I wish I can speak English as fluently as my manager.', 'I wish I could speak English as fluently as my manager.', '"Wish" about the present takes a past form: "could".'],
  ['cx', 'Only after the launch we realised the price was too low.', ['Only after the launch did we realise the price was too low.', 'Only after the launch did we realize the price was too low.'], 'After "Only after..." at the start, invert the main clause: did we realise.'],
  ['cx', 'So complex the problem was that nobody could solve it quickly.', 'So complex was the problem that nobody could solve it quickly.', 'After "So + adjective" at the start, invert: was the problem.'],
  ['cx', 'Had I knew about the program, I would have applied.', 'Had I known about the program, I would have applied.', '"Had" + past participle "known".'],
  ['cx', 'Had the team tested the price earlier, they would have avoided the loss.', null, 'Correct. Inverted third conditional.'],
  ['cx', 'The more you practise, the more confident you become.', null, 'Correct. "The more..., the more..." comparative structure.'],
  ['cx', 'Under no circumstances should you share your API key.', null, 'Correct. Negative phrase at the start + inversion (should you).'],
  ['cx', 'Were the market to change suddenly, we would need a new strategy.', null, 'Correct. Formal inverted conditional = "If the market were to change".'],
  ['cx', 'She recommended that he apply for the scholarship.', null, 'Correct. Subjunctive after "recommend that": base verb "apply".'],
  ['cx', 'What we need is more data from real users.', null, 'Correct. Cleft sentence for emphasis.']
];

// Kartu konsep untuk 3 menit grammar review
window.CONCEPTS = {
  sva: [
    {t: 'Find the real subject', rule: 'The verb agrees with the head noun, not with the noun closest to it. Phrases with "of", "with", "along with", and relative clauses do not change the subject.',
     ex: [[0, 'The number of startups have grown.'], [1, 'The number of startups has grown.'], [0, 'One of the challenges are cost.'], [1, 'One of the challenges is cost.']],
     tip: 'Cover the "of + ..." phrase with your finger. What is left is your subject.'},
    {t: 'Tricky singular and plural words', rule: 'Singular: each, every, everyone, nobody, the number of, uncountable nouns (information, research, advice). Plural: a number of, both, many, several. After "there is/are", the verb agrees with the noun that follows.',
     ex: [[0, 'Everyone have submitted the form.'], [1, 'Everyone has submitted the form.'], [1, 'A number of users have asked for refunds.'], [0, 'There is many reasons.']],
     tip: '"The number of" = one number (singular). "A number of" = many (plural).'}
  ],
  aux: [
    {t: 'Every tense needs its helper', rule: 'Perfect = have/has/had + past participle. Continuous = be + -ing. Passive = be + past participle. In English, the helper (auxiliary) cannot be dropped like in Indonesian.',
     ex: [[0, 'It always been my biggest enemy.'], [1, 'It has always been my biggest enemy.'], [0, 'I been working here for a year.'], [1, 'I have been working here for a year.']],
     tip: 'Every time you write "been", check that have/has/had comes before it.'},
    {t: 'One verb carries the tense', rule: 'After do/does/did and modals (can, will, should, must), the main verb goes back to the base form. Also: "agree" is already a verb, so no "am".',
     ex: [[0, 'Does it works?'], [1, 'Does it work?'], [0, 'Did you finished?'], [1, 'Did you finish?'], [0, 'I am agree.'], [1, 'I agree.']],
     tip: 'If the helper already shows tense or person (does, did), the main verb stays plain.'}
  ],
  vf: [
    {t: 'Verb patterns: "to + verb" or "-ing"?', rule: '"To + base": be supposed to, expect, plan, decide, want, need. "-ing": suggest, avoid, consider, enjoy, finish. "To" as a preposition + -ing: be used to, look forward to, be committed to. "Make/let + object + base" (no to).',
     ex: [[0, 'AI supposes to help people.'], [1, 'AI is supposed to help people.'], [0, 'She suggested to use Notion.'], [1, 'She suggested using Notion.'], [0, 'I look forward to hear from you.'], [1, 'I look forward to hearing from you.']],
     tip: 'Learn verbs together with their pattern, as one chunk: "avoid doing", "be supposed to do".'},
    {t: 'Choosing the tense', rule: 'Past simple for a finished time (yesterday, in 2023). Present perfect for up to now (since, for, already, ever). Past perfect for the earlier of two past events. In "if" clauses about the real future, use present simple. For unreal past: if + had done, would have done.',
     ex: [[0, 'I have met the client yesterday.'], [1, 'I met the client yesterday.'], [0, 'I am working here since Monday.'], [1, 'I have been working here since Monday.'], [0, 'If it will rain, we stay inside.'], [1, 'If it rains, we will stay inside.']],
     tip: 'Look for time signals first: "yesterday" means past simple, "since/for" means present perfect.'}
  ],
  prep: [
    {t: 'Dependent prepositions: learn in chunks', rule: 'Many words always come with the same preposition. You cannot guess them from Indonesian, so learn the whole chunk.',
     ex: [[1, 'dependent on, depend on, focus on, impact on'], [1, 'interested in, increase in, involved in'], [1, 'good at, responsible for, capable of, reply to'], [0, 'more dependent to AI'], [1, 'more dependent on AI']],
     tip: 'When you save a new word, also save its preposition: not "dependent", but "dependent on".'},
    {t: 'When there is NO preposition', rule: 'Some verbs take a direct object: discuss, contact, enter, attend, mention, emphasise, approach. "Despite" never takes "of". Time: in March, on Friday, at 3 p.m.; for + duration, since + starting point.',
     ex: [[0, 'We discussed about the plan.'], [1, 'We discussed the plan.'], [0, 'Despite of the delay'], [1, 'Despite the delay'], [0, 'since three years'], [1, 'for three years']],
     tip: 'Indonesian "membahas tentang" tempts you to add "about". In English, discuss already includes it.'}
  ],
  wf: [
    {t: 'The right word class in the right slot', rule: 'After be/become/seem: adjective (careful, dependent). Before a noun: adjective. Before an adjective or to describe a verb: adverb (economically, significantly). After a/the/adjective: noun (an effect, effective communication).',
     ex: [[0, 'more depending on AI'], [1, 'more dependent on AI'], [0, 'economic sustainable'], [1, 'economically sustainable'], [0, 'Effective communicate'], [1, 'Effective communication']],
     tip: 'Ask what the slot needs: a thing (noun), a description (adjective), an action (verb), or "how" (adverb).'},
    {t: 'Common word families', rule: 'affect (v) / effect (n); analyse (v) / analysis (n) / analytical (adj); depend (v) / dependent (adj) / dependence (n); convince (v) / convincing (adj); inform (v) / informative (adj); difficult (adj) / difficulty (n).',
     ex: [[0, 'a significant affect'], [1, 'a significant effect'], [0, 'We need to analysis the data.'], [1, 'We need to analyse the data.']],
     tip: 'Common endings: -tion/-ment/-ity = noun; -ive/-ful/-ous/-able = adjective; -ly = adverb.'}
  ],
  art: [
    {t: 'a / an / the / no article', rule: 'a/an: one singular countable thing, mentioned for the first time. the: something specific that both of you know. No article: general plural or uncountable meaning (Sustainability matters. Students need feedback). a/an follows SOUND: a university, an hour, an MBA.',
     ex: [[0, 'The sustainability is important.'], [1, 'Sustainability is important.'], [0, 'an university'], [1, 'a university'], [1, 'an hour']],
     tip: 'A singular countable noun can never stand alone. It always needs a/an/the/my/this...'},
    {t: 'Countable or uncountable?', rule: 'Uncountable (no a/an, no plural): information, advice, research, work, feedback, equipment, knowledge. Use "a piece of advice", "studies", "tasks". Superlatives need "the": one of the best.',
     ex: [[0, 'an advice'], [1, 'some advice / a piece of advice'], [0, 'many researches'], [1, 'many studies / much research'], [0, 'one of best'], [1, 'one of the best']],
     tip: 'If you can\'t put a number in front of it (two advices?), it is uncountable.'}
  ],
  ss: [
    {t: 'One connector per link', rule: 'Although, because, when, if already join two clauses, so do not add but/so. A comma alone cannot join two complete sentences (comma splice): use a full stop, a semicolon, or a connector.',
     ex: [[0, 'Although it was hard, but we finished.'], [1, 'Although it was hard, we finished.'], [0, 'It worked, users liked it.'], [1, 'It worked; users liked it.']],
     tip: 'Indonesian "walaupun... tetapi" becomes just "although..." in English.'},
    {t: 'Word order and subjects', rule: 'Inside a sentence, a question uses statement order: "Can you tell me where the room is?" Do not repeat a subject with a pronoun (The users who joined they...). English always needs a subject: "It is important to...".',
     ex: [[0, "I don't know what does she want."], [1, "I don't know what she wants."], [0, 'Is important to test.'], [1, 'It is important to test.']],
     tip: 'After "I don\'t know / Can you tell me / I wonder", no question word order.'}
  ],
  cx: [
    {t: 'Inversion after negative or limiting words', rule: 'When a sentence starts with Not only, Rarely, Hardly...when, Only after, Under no circumstances, or So + adjective, put the auxiliary before the subject. Use do/does/did if there is no other auxiliary.',
     ex: [[0, 'Rarely we see this.'], [1, 'Rarely do we see this.'], [0, 'Not only the app is cheap...'], [1, 'Not only is the app cheap...']],
     tip: 'It feels like a question form, but it is a statement. Use it in formal writing and IELTS Task 2 for variety, not in every paragraph.'},
    {t: 'Unreal conditionals and wishes', rule: 'Unreal past: If I had known (not "would have known"), I would have helped. Inverted: Had I known... Wish about now: I wish I could/were. "It\'s time we + past simple".',
     ex: [[0, 'If I would have known...'], [1, 'If I had known...'], [0, 'I wish I can...'], [1, 'I wish I could...'], [1, 'Had I known earlier, I would have applied.']],
     tip: '"Would" belongs in the result clause, never in the if-clause.'}
  ]
};

// Struktur target untuk latihan membuat kalimat (4 menit)
window.TARGETS = {
  sva: 'a subject with an "of" phrase or "each/everyone" (e.g. "One of the..., The number of..., Each of...")',
  aux: 'present perfect with "has/have been" or a question with "does/did"',
  vf: 'a verb pattern: "be supposed to", "avoid/suggest + -ing", or "look forward to + -ing"',
  prep: 'a word with a fixed preposition: "dependent on", "responsible for", "interested in", "focus on"',
  wf: 'an adverb + adjective pair (e.g. "economically sustainable") or a noun form (e.g. "communication", "analysis")',
  art: 'an uncountable noun (research, advice, information) and a superlative ("one of the...")',
  ss: 'a sentence with "although" or "because" (one connector only) and an indirect question',
  cx: 'an inversion ("Not only...", "Rarely...", "Had I known...")'
};

// Rencana 4 minggu awal (urutan diubah otomatis setelah diagnostic)
window.WEEKS = [['aux', 'sva'], ['vf'], ['prep', 'wf'], ['art', 'ss']];
