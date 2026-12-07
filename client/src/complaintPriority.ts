export type ComplaintPriority = 'urgent' | 'high' | 'routine';

// Explainable offline triage: safety/essential-service signals outrank routine maintenance.
const urgentPatterns = [
  /\b(?:electric shock|electrocution|live wire|exposed wire|fallen wire|sparking|transformer fire|electrical fire|gas leak|building collapse|open manhole|flood(?:ing)?|waterlogging|sewage overflow|sewer overflow|road collapse|sinkhole|traffic signal (?:failure|outage)|tree fall(?:en)? on (?:a )?road)\b/i,
  /\b(?:electricity|electric|power)\b.{0,45}\b(?:cuts?(?:\s+off)?|outage|failure|off|not\s+available|no\s+power)\b/i,
  /\bno\s+(?:electricity|power|water supply|water)\b/i,
  /\b(?:water\s+(?:leak(?:age)?|line\s+leak|supply\s+leak)|pipe\s+(?:burst|leak)|leak(?:age)?\s+of\s+water)\b/i,
  /(?:ವಿದ್ಯುತ್\s*(?:ಕಡಿತ|ಇಲ್ಲ)|ನೀರು\s*(?:ಸೋರಿಕೆ|ಪೂರೈಕೆ\s*ಕಡಿತ)|ಪೈಪ್\s*ಒಡೆದ|ಬದುಕು\s*ತಂತಿ|बिजली\s*(?:कट|गुल|नहीं)|पानी\s*(?:का\s*)?(?:रिसाव|लीक)|पाइप\s*(?:फटा|टूटा)|खुला\s*मैनहोल)/i,
];
const highPatterns = [
  /\b(?:low water pressure|water supply|pipeline maintenance|sewer|drain(?:age)? blockage|street ?light|pothole|road damage|road repair|garbage|waste|sanitation|broken footpath|public toilet|traffic signal)\b/i,
  /(?:ಕಸದ\s*ಸಂಗ್ರಹ|ಚರಂಡಿ\s*(?:ತಡೆ|ಮುಚ್ಚು)|ಬೀದಿ\s*ದೀಪ|ಗುಂಡಿ|ರಸ್ತೆ\s*ಹಾನಿ|ಕಸ\s*ತೆಗೆಯುವಿಕೆ|सड़क\s*(?:गड्ढा|क्षति)|नाली\s*(?:जाम|अवरोध)|कचरा\s*(?:जमा|नहीं\s*उठा)|स्ट्रीट\s*लाइट)/i,
];

export function classifyComplaint(title: string, description: string): ComplaintPriority {
  const text = `${title} ${description}`.normalize('NFKC');
  if (urgentPatterns.some(pattern => pattern.test(text))) return 'urgent';
  if (highPatterns.some(pattern => pattern.test(text))) return 'high';
  return 'routine';
}

export function needsUrgentDecision(status: string, title: string, description: string): boolean {
  return status === 'SUBMITTED' && classifyComplaint(title, description) === 'urgent';
}
