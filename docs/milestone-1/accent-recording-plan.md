# Accent recording plan

**Purpose:** measure speech-to-text accuracy and question detection on the voices our users and their interviewers actually have, before choosing a provider.

## Who to record

| Group | Speakers | Minutes each | Notes |
| --- | --- | --- | --- |
| Pakistani English: Punjab | 5 | 6 | Mix of Lahore, Islamabad and smaller cities |
| Pakistani English: Sindh | 4 | 6 | Include Karachi |
| Pakistani English: Khyber Pakhtunkhwa | 3 | 6 | |
| Pakistani English: Balochistan, Gilgit-Baltistan or Azad Kashmir | 2 | 6 | |
| Indian English | 3 | 6 | Common among interviewers |
| US or UK English | 3 | 6 | Reference group |
| **Total** | **20** | **About 2 hours** | Aim for an even gender split and a spread of ages |

Add 30 minutes of Urdu and Urdu-English from six of the Pakistani speakers.

## What each speaker records

1. **Interviewer role, read (2 minutes):** 25 questions from [evaluation-set.csv](evaluation-set.csv), including 5 non-questions. Rotate the questions so the full set is covered.
2. **Interviewer role, natural (2 minutes):** ask three questions of their choice in their own words.
3. **Candidate role, natural (2 minutes):** answer two questions, such as "Tell me about yourself" and a behavioral question.
4. **Urdu speakers (5 minutes):** the five mixed-language questions, plus one natural answer in Urdu or Urdu-English.

## Recording conditions

Spread the 20 speakers across these conditions, so each condition has at least four speakers.

| Condition | How |
| --- | --- |
| Clean | Wired headset, quiet room |
| Laptop microphone | Built-in microphone at normal distance |
| Through a meeting app | Speaker on one Zoom, Meet or Teams call; record the call audio on the other end, as our app will hear it |
| Background noise | Fan, traffic or office noise at a normal level |
| Bluetooth headset | Common source of low-quality call audio |

Save files as WAV, 16 kHz, mono, one file per speaker per section, named `S07_interviewer_read_laptop.wav`.

## Ground truth

Two people transcribe each file independently in plain text. A third resolves differences. Mark which lines are questions. Record the group, condition and gender in a spreadsheet, without names.

## Consent and data handling

- Get written consent before recording, using the form below. Pay or thank participants as you see fit.
- Store recordings encrypted, with access limited to the team.
- Send them only to providers whose terms forbid training on our data, and turn on zero retention where offered.
- Delete recordings 12 months after collection, or sooner on request.

### Consent form (adapt with your lawyer)

> I agree to be recorded reading and answering interview questions for [Company name] to test speech recognition software. The recordings may be processed by speech-recognition providers under agreements that do not allow them to train on the data. They will be stored securely, used only for testing, not published, and deleted within 12 months. I can withdraw at any time by contacting [email], and my recordings will then be deleted.
>
> Name: ______ Signature: ______ Date: ______

## Pass criteria for milestone 4

- Word error rate at or below 12% overall, and no speaker group above 18%.
- At least 90% of the read questions detected as questions, with no more than 10% of non-questions wrongly triggered.
