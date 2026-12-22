import { FREE_DRILLS, swapLeftRight } from '../lib/drills';
import type { Language } from '../lib/i18n';
import type { RoundTimerConfig } from '../lib/roundTimer';
import type { Stance } from '../live/reference';
import { MOVE_LIBRARY, MoveId } from './moveLibrary';

export interface ThirtyDayPlanDay {
  day: number;
  isRecovery: boolean;
  title: string;
  titleTa: string;
  goal: string;
  goalTa: string;
  /** Existing warm-up drill id from FREE_DRILLS (null on recovery days). */
  warmupId: string | null;
  /** Ordered main move ids from MOVE_LIBRARY (empty on recovery days). */
  moves: readonly MoveId[];
  /** Existing cool-down drill ids from FREE_DRILLS. */
  cooldownIds: readonly string[];
  /** Three short coaching steps written for orthodox; left/right swaps cleanly for southpaw. */
  steps: readonly [string, string, string];
  stepsTa: readonly [string, string, string];
  commonMistake: string;
  commonMistakeTa: string;
  /** Shown only when stance === 'southpaw' (days 3, 5, 12, 15, 19). */
  southpawTip?: string;
  southpawTipTa?: string;
  /** Round timer preset; null on recovery days. */
  timerPreset: RoundTimerConfig | null;
}

export const THIRTY_DAY_PLAN: readonly ThirtyDayPlanDay[] = [
  {
    day: 1,
    isRecovery: false,
    title: 'Guard and stance, high guard',
    titleTa: 'கார்ட், நிலைப்பாடு மற்றும் ஹை கார்ட்',
    goal: 'Build a balanced stance and a tight high guard shell.',
    goalTa: 'சமநிலையான நிலைப்பாடு மற்றும் உறுதியான ஹை கார்ட் தடுப்பை உருவாக்குங்கள்.',
    warmupId: 'warmup-arm-circles',
    moves: ['guard', 'high-guard'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Stand with your left foot forward, knees soft, and chin tucked down.',
      'Hold your fists at your cheeks, then raise them tight to your forehead for high guard.',
      'Keep both elbows pulled in close to protect your ribs.',
    ],
    stepsTa: [
      'முன் காலை முன்னால் வைத்து, முழங்கால்கள் தளர்வாக, தாடையை கீழே வைத்து நில்லுங்கள்.',
      'கைகளை கன்னத்தின் அருகே வைத்து, பிறகு ஹை கார்டுக்கு நெற்றியில் இறுக்கமாக உயர்த்துங்கள்.',
      'விலா எலும்புகளைப் பாதுகாக்க இரு முழங்கைகளையும் உள்ளே நெருக்கமாக வைத்திருங்கள்.',
    ],
    commonMistake: 'Flaring the elbows wide or standing with feet in a single straight line.',
    commonMistakeTa: 'முழங்கைகளை வெளியே விரிப்பது அல்லது கால்களை ஒரே நேர்கோட்டில் வைப்பது.',
    timerPreset: { rounds: 3, roundSec: 60, restSec: 30 },
  },
  {
    day: 2,
    isRecovery: false,
    title: 'Step in, step out',
    titleTa: 'முன்னேறி பின்வாங்கல்',
    goal: 'Move forward and back smoothly without crossing your feet.',
    goalTa: 'கால்களைக் குறுக்கிடாமல் முன்னும் பின்னும் சீராக நகருங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['step-in-out'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Start in your stance with your left foot forward and hands high.',
      'Step in by moving your left foot first, then slide your right foot behind it.',
      'Step out by moving your right foot back first, then bring your left foot back.',
    ],
    stepsTa: [
      'உங்கள் நிலைப்பாட்டில் முன் கால் முன்னால், கைகள் மேலே இருக்கத் தொடங்குங்கள்.',
      'முன்னேறும்போது முன் காலை முதலில் நகர்த்தி, பின் காலை தொடர்ந்து இழுத்து வாருங்கள்.',
      'பின்வாங்கும்போது பின் காலை முதலில் பின்னால் வைத்து, முன் காலை தொடர்ந்து கொண்டு வாருங்கள்.',
    ],
    commonMistake: 'Bringing the feet together or crossing them while stepping.',
    commonMistakeTa: 'நகரும்போது கால்களை சேர்த்து வைப்பது அல்லது குறுக்கிடுவது.',
    timerPreset: { rounds: 3, roundSec: 60, restSec: 30 },
  },
  {
    day: 3,
    isRecovery: false,
    title: 'Jab',
    titleTa: 'ஜாப்',
    goal: 'Snap a straight, fast lead-hand jab and return to guard.',
    goalTa: 'வேகமான நேர் முன் கை ஜாப் அடித்து கார்டுக்குத் திரும்புங்கள்.',
    warmupId: 'warmup-shoulder-rolls',
    moves: ['jab'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Hold a balanced stance with your left foot forward and chin tucked.',
      'Snap your lead hand straight out at nose height without dropping it first.',
      'Pull your lead hand straight back while your rear hand stays glued to your cheek.',
    ],
    stepsTa: [
      'முன் கால் முன்னால், தாடை கீழே வைத்து சமநிலையான நிலைப்பாட்டில் நில்லுங்கள்.',
      'முன் கையை கீழே இறக்காமல் மூக்கு உயரத்தில் நேராக வேகமாக நீட்டுங்கள்.',
      'பின் கை கன்னத்தில் ஒட்டியிருக்க, முன் கையை நேராக வேகமாகத் திரும்ப எடுங்கள்.',
    ],
    commonMistake: 'Dropping the rear hand away from the cheek while throwing the jab.',
    commonMistakeTa: 'ஜாப் அடிக்கும்போது பின் கையை கன்னத்திலிருந்து கீழே இறக்குவது.',
    southpawTip: 'Against an orthodox boxer, keep your front foot outside theirs.',
    southpawTipTa: 'ஆர்த்தடாக்ஸ் குத்துச்சண்டை வீரருக்கு எதிராக, உங்கள் முன் காலை அவர்களின் காலுக்கு வெளியே வைத்திருங்கள்.',
    timerPreset: { rounds: 3, roundSec: 60, restSec: 30 },
  },
  {
    day: 4,
    isRecovery: false,
    title: 'Jab while stepping in and out',
    titleTa: 'முன்னேறி பின்வாங்கும்போது ஜாப்',
    goal: 'Coordinate your lead jab with your front-foot step.',
    goalTa: 'முன் கால் நகர்வுடன் முன் கை ஜாப்பை ஒருங்கிணைத்து அடியுங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['step-in-out', 'jab'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Step forward with your left foot and land your lead jab at the same moment.',
      'Slide your right foot up to keep your stance width even.',
      'Snap the lead hand back to your cheek as you step back out with your right foot first.',
    ],
    stepsTa: [
      'முன் காலை முன்னால் வைக்கும் அதே நேரத்தில் முன் கை ஜாப்பை அடியுங்கள்.',
      'நிலைப்பாட்டின் அகலத்தை சீராக வைக்க பின் காலை தொடர்ந்து நகர்த்துங்கள்.',
      'பின் காலை முதலில் பின்னால் எடுத்து நகரும்போது முன் கையை கன்னத்திற்குத் திரும்பக் கொண்டு வாருங்கள்.',
    ],
    commonMistake: 'Leaning the head forward past the front knee instead of stepping.',
    commonMistakeTa: 'கால் நகர்த்தாமல் தலையை முன் முழங்காலைத் தாண்டி சாய்ப்பது.',
    timerPreset: { rounds: 3, roundSec: 60, restSec: 30 },
  },
  {
    day: 5,
    isRecovery: false,
    title: 'Cross',
    titleTa: 'கிராஸ்',
    goal: 'Drive power through the rear foot, hip, and straight rear hand.',
    goalTa: 'பின் கால், இடுப்பு சுழற்சியுடன் வலிமையான நேர் கிராஸ் அடியுங்கள்.',
    warmupId: 'warmup-arm-circles',
    moves: ['cross'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Start in your stance with your left foot forward and both hands high.',
      'Lift your rear heel slightly, turn your rear hip forward, and drive your rear hand straight.',
      'Keep your lead hand tight to your cheek, then pull the rear hand straight back.',
    ],
    stepsTa: [
      'முன் கால் முன்னால், இரு கைகளும் மேலே இருக்க நிலைப்பாட்டில் தொடங்குங்கள்.',
      'பின் குதிகாலை லேசாக உயர்த்தி, இடுப்பை முன்னால் சுழற்றி பின் கையை நேராக அடியுங்கள்.',
      'முன் கை கன்னத்தில் இறுக்கமாக இருக்க, பின் கையை நேராகத் திரும்ப எடுங்கள்.',
    ],
    commonMistake: 'Pushing the cross with only the arm without turning the rear hip.',
    commonMistakeTa: 'பின் இடுப்பை சுழற்றாமல் கையால் மட்டும் கிராஸ் தள்ளுவது.',
    southpawTip: 'Your straight rear cross travels down the open middle against an orthodox guard.',
    southpawTipTa: 'ஆர்த்தடாக்ஸ் கார்டுக்கு எதிராக உங்கள் நேரான பின் கிராஸ் திறந்த நடுப்பகுதியில் துல்லியமாகச் செல்லும்.',
    timerPreset: { rounds: 3, roundSec: 60, restSec: 30 },
  },
  {
    day: 6,
    isRecovery: false,
    title: 'Jab-cross',
    titleTa: 'ஜாப்-கிராஸ்',
    goal: 'Link the 1-2 straight combination with crisp guard return.',
    goalTa: '1-2 நேர் குத்து இணைப்பை வேகமான கார்ட் திரும்பலுடன் பழகுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab', 'cross'],
    cooldownIds: ['cooldown-breathing'],
    steps: [
      'Throw a crisp lead jab straight out while keeping your rear hand at your cheek.',
      'As the lead hand returns to your cheek, turn your rear hip and fire the cross.',
      'Snap the rear hand back to guard and reset your balance before the next combo.',
    ],
    stepsTa: [
      'பின் கை கன்னத்தில் இருக்க, வேகமான முன் கை ஜாப்பை நேராக அடியுங்கள்.',
      'முன் கை கன்னத்திற்குத் திரும்பும்போது, பின் இடுப்பை சுழற்றி கிராஸ் அடியுங்கள்.',
      'பின் கையை கார்டுக்கு வேகமாகத் திரும்ப எடுத்து சமநிலையை மீட்டெடுங்கள்.',
    ],
    commonMistake: 'Leaving the lead hand low after the jab while throwing the cross.',
    commonMistakeTa: 'ஜாப் அடித்த பின் முன் கையை கீழே விட்டுவிட்டு கிராஸ் அடிப்பது.',
    timerPreset: { rounds: 4, roundSec: 60, restSec: 30 },
  },
  {
    day: 7,
    isRecovery: true,
    title: 'Recovery: stretch and breathing',
    titleTa: 'ஓய்வு மற்றும் மீட்பு: நீட்சி மற்றும் மூச்சுப் பயிற்சி',
    goal: 'Loosen your shoulders, hips, and calves, and slow your breathing.',
    goalTa: 'தோள்பட்டை, இடுப்பு மற்றும் கால்களை தளர்த்தி மூச்சை நிதானப்படுத்துங்கள்.',
    warmupId: null,
    moves: [],
    cooldownIds: ['cooldown-shoulder-stretch', 'cooldown-hip-calf', 'cooldown-breathing'],
    steps: [
      'Pull your left arm across your chest for 20 seconds, then switch to your right arm.',
      'Step your left foot forward into a gentle lunge to stretch your right calf, then switch.',
      'Stand tall, breathe in for 4 counts through your nose, and breathe out for 6 counts.',
    ],
    stepsTa: [
      'ஒரு கையை மார்பின் குறுக்கே இழுத்து 20 வினாடிகள் வைத்திருந்து, பின் மற்ற கையை மாற்றுங்கள்.',
      'முன் காலை முன்னால் வைத்து பின் கால் தசையை மெதுவாக நீட்டி, பின் கால்களை மாற்றுங்கள்.',
      'நிமிர்ந்து நின்று, மூக்கால் 4 எண்ணி மூச்சு உள்ளிழுத்து, 6 எண்ணி மெதுவாக வெளியிடுங்கள்.',
    ],
    commonMistake: 'Rushing through stretches or holding your breath.',
    commonMistakeTa: 'நீட்சிப் பயிற்சிகளை அவசரமாகச் செய்வது அல்லது மூச்சைப் பிடித்துக் கொள்வது.',
    timerPreset: null,
  },
  {
    day: 8,
    isRecovery: false,
    title: 'Jab-cross, then step out',
    titleTa: 'ஜாப்-கிராஸ் அடித்து பின்வாங்கல்',
    goal: 'Exit out of range cleanly after throwing your 1-2.',
    goalTa: '1-2 அடித்த பிறகு தாக்குதல் எல்லையிலிருந்து பாதுகாப்பாக பின்வாங்குங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['jab', 'cross', 'step-in-out'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Fire a sharp lead jab and rear cross from a solid stance.',
      'Snap both hands straight back to your cheeks before moving your feet.',
      'Push off your left foot and step out cleanly with your right foot leading back.',
    ],
    stepsTa: [
      'உறுதியான நிலைப்பாட்டில் இருந்து வேகமான ஜாப் மற்றும் கிராஸ் அடியுங்கள்.',
      'கால்களை நகர்த்தும் முன் இரு கைகளையும் கன்னத்திற்குத் திரும்பக் கொண்டு வாருங்கள்.',
      'முன் காலில் இருந்து உந்தி, பின் கால் முதலில் செல்லுமாறு பாதுகாப்பாக பின்வாங்குங்கள்.',
    ],
    commonMistake: 'Admiring your punches and standing still on the line after the cross.',
    commonMistakeTa: 'கிராஸ் அடித்த பிறகு நகராமல் அதே நேர்கோட்டில் நிற்பது.',
    timerPreset: { rounds: 3, roundSec: 90, restSec: 30 },
  },
  {
    day: 9,
    isRecovery: false,
    title: 'Lead hook',
    titleTa: 'லீட் ஹூக்',
    goal: 'Turn your front foot and hip with a shoulder-high bent elbow.',
    goalTa: 'தோள்பட்டை உயர முழங்கையுடன் முன் கால் மற்றும் இடுப்பை சுழற்றி லீட் ஹூக் அடியுங்கள்.',
    warmupId: 'warmup-shoulder-rolls',
    moves: ['lead-hook'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Keep your rear hand glued to your cheek and shift a touch of weight onto your front leg.',
      'Lift your lead elbow to shoulder height with a 90-degree bend and pivot your front foot and hip.',
      'Stop the hook past your centerline and snap your lead hand straight back to guard.',
    ],
    stepsTa: [
      'பின் கையை கன்னத்தில் ஒட்டி வைத்து, எடையை சிறிது முன் காலுக்கு மாற்றுங்கள்.',
      'முன் முழங்கையை தோள்பட்டை உயரத்தில் 90 டிகிரி மடக்கி, முன் காலையும் இடுப்பையும் சுழற்றுங்கள்.',
      'மையக்கோட்டைத் தாண்டியதும் ஹூக்கை நிறுத்தி முன் கையை கார்டுக்குத் திரும்ப எடுங்கள்.',
    ],
    commonMistake: 'Winding the lead arm far back before swinging, or dropping the elbow.',
    commonMistakeTa: 'அடிக்கும் முன் கையைப் பின்னால் இழுப்பது அல்லது முழங்கையைக் கீழே இறக்குவது.',
    timerPreset: { rounds: 3, roundSec: 90, restSec: 30 },
  },
  {
    day: 10,
    isRecovery: false,
    title: 'Jab-cross-lead hook',
    titleTa: 'ஜாப்-கிராஸ்-லீட் ஹூக்',
    goal: 'Flow smoothly from straight punches into a tight lead hook.',
    goalTa: 'நேர் குத்துகளிலிருந்து துல்லியமான லீட் ஹூக்கிற்கு சீராக மாறுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab', 'cross', 'lead-hook'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Throw a crisp lead jab followed by a full-hip rear cross.',
      'Use the weight shift from your cross to load your front leg for the lead hook.',
      'Turn your front hip into the lead hook while your rear hand guards your cheek.',
    ],
    stepsTa: [
      'வேகமான ஜாப் அடித்து, தொடர்ந்து முழு இடுப்பு சுழற்சியுடன் கிராஸ் அடியுங்கள்.',
      'கிராஸின் எடை மாற்றத்தைப் பயன்படுத்தி லீட் ஹூக்கிற்கு முன் காலில் தயாராகுங்கள்.',
      'பின் கை கன்னத்தைக் காக்க, முன் இடுப்பை சுழற்றி லீட் ஹூக் அடியுங்கள்.',
    ],
    commonMistake: 'Over-swinging the lead hook and losing balance onto the front toes.',
    commonMistakeTa: 'லீட் ஹூக்கை அதிகமாக வீசி சமநிலையை இழப்பது.',
    timerPreset: { rounds: 3, roundSec: 90, restSec: 30 },
  },
  {
    day: 11,
    isRecovery: false,
    title: 'Slip left and right',
    titleTa: 'இடது மற்றும் வலது ஸ்லிப்',
    goal: 'Move your head just off the punch line while keeping hands up.',
    goalTa: 'கைகளை மேலே வைத்தபடி தலையை குத்துக் கோட்டிலிருந்து சிறிது வெளியே நகர்த்துங்கள்.',
    warmupId: 'warmup-shoulder-rolls',
    moves: ['slip'],
    cooldownIds: ['cooldown-breathing'],
    steps: [
      'Start in a tight guard with both fists at your cheeks and knees softly bent.',
      'Slip left by bending your knees slightly and turning your rear shoulder toward your left knee.',
      'Slip right by turning your lead shoulder toward your right hip, eyes forward the whole time.',
    ],
    stepsTa: [
      'இரு கைகளும் கன்னத்தில், முழங்கால்கள் தளர்வாக இருக்க இறுக்கமான கார்டில் தொடங்குங்கள்.',
      'முழங்கால்களை சிறிது மடக்கி தோள்பட்டையைச் சுழற்றி ஒரு பக்கம் ஸ்லிப் செய்யுங்கள்.',
      'கண்கள் எப்போதும் முன்னால் பார்த்தபடி மறுபக்கம் ஸ்லிப் செய்யுங்கள்.',
    ],
    commonMistake: 'Bending far sideways at the waist or dropping your hands when slipping.',
    commonMistakeTa: 'இடுப்பில் அதிகமாக பக்கவாட்டில் சாய்வது அல்லது ஸ்லிப் செய்யும்போது கைகளை இறக்குவது.',
    timerPreset: { rounds: 3, roundSec: 90, restSec: 30 },
  },
  {
    day: 12,
    isRecovery: false,
    title: 'Slip, then cross',
    titleTa: 'ஸ்லிப் செய்து கிராஸ்',
    goal: 'Load your rear leg on the slip and fire a sharp counter cross.',
    goalTa: 'ஸ்லிப்பில் பின் காலில் எடையை ஏற்றி கூர்மையான எதிர் கிராஸ் அடியுங்கள்.',
    warmupId: 'warmup-arm-circles',
    moves: ['slip', 'cross'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Slip outside toward your rear side with a soft knee bend and both hands high.',
      'Keep your eyes locked on the target as your rear hip loads.',
      'Uncoil your rear hip and drive a straight cross down the middle, then return to guard.',
    ],
    stepsTa: [
      'முழங்கால்களை சிறிது மடக்கி இரு கைகளும் மேலே இருக்க பின் பக்கமாக ஸ்லிப் செய்யுங்கள்.',
      'பின் இடுப்பில் எடை ஏறும்போது கண்கள் இலக்கைப் பார்த்திருக்கட்டும்.',
      'பின் இடுப்பை சுழற்றி நடுவில் நேர் கிராஸ் அடித்து கார்டுக்குத் திரும்புங்கள்.',
    ],
    commonMistake: 'Standing straight up before punching instead of driving from the slip.',
    commonMistakeTa: 'ஸ்லிப்பில் இருந்து உடனே அடிக்காமல் முதலில் நிமிர்ந்து நின்று பிறகு அடிப்பது.',
    southpawTip: 'Slip outside an orthodox jab to your left, then drive your rear cross straight back.',
    southpawTipTa: 'ஆர்த்தடாக்ஸ் ஜாப்பைத் தவிர்த்து வெளியே ஸ்லிப் செய்து, உங்கள் பின் கிராஸை நேராக எதிர் அடியுங்கள்.',
    timerPreset: { rounds: 3, roundSec: 90, restSec: 30 },
  },
  {
    day: 13,
    isRecovery: false,
    title: 'Jab-cross-lead hook, then slip',
    titleTa: 'ஜாப்-கிராஸ்-லீட் ஹூக், பிறகு ஸ்லிப்',
    goal: 'Always move your head after finishing a combination.',
    goalTa: 'காம்போ முடிந்தவுடன் எப்போதும் தலையை நகர்த்தி பாதுகாத்துக்கொள்ளுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab', 'cross', 'lead-hook', 'slip'],
    cooldownIds: ['cooldown-breathing'],
    steps: [
      'Throw a smooth 1-2-3: lead jab, rear cross, and tight lead hook.',
      'Bring your lead hand back to your cheek as soon as the hook finishes.',
      'Slip your head off the centerline before resetting your stance.',
    ],
    stepsTa: [
      '1-2-3 காம்போவை சீராக அடியுங்கள்: ஜாப், கிராஸ் மற்றும் லீட் ஹூக்.',
      'ஹூக் முடிந்தவுடன் முன் கையை உடனே கன்னத்திற்குக் கொண்டு வாருங்கள்.',
      'நிலைப்பாட்டை மீட்டெடுக்கும் முன் தலையை நேர்கோட்டிலிருந்து ஸ்லிப் செய்யுங்கள்.',
    ],
    commonMistake: 'Stopping with your head still in the center after the lead hook.',
    commonMistakeTa: 'லீட் ஹூக் அடித்த பிறகு தலையை நகர்த்தாமல் நடுவில் நிறுத்துவது.',
    timerPreset: { rounds: 4, roundSec: 90, restSec: 30 },
  },
  {
    day: 14,
    isRecovery: true,
    title: 'Recovery: stretch and breathing',
    titleTa: 'ஓய்வு மற்றும் மீட்பு: நீட்சி மற்றும் மூச்சுப் பயிற்சி',
    goal: 'Recover from week 2 with calm stretching and deep breathing.',
    goalTa: 'இரண்டாம் வாரப் பயிற்சிக்குப் பின் அமைதியான நீட்சி மற்றும் ஆழமான மூச்சுப் பயிற்சி.',
    warmupId: null,
    moves: [],
    cooldownIds: ['cooldown-shoulder-stretch', 'cooldown-hip-calf', 'cooldown-breathing'],
    steps: [
      'Stretch your left shoulder across your chest, hold gently, then stretch your right shoulder.',
      'Ease into a soft lunge with your left foot forward to open the hip and calf, then switch.',
      'Finish with slow 4-second inhales and 6-second exhales.',
    ],
    stepsTa: [
      'தோள்பட்டைகளை மார்பின் குறுக்கே மெதுவாக நீட்டி இரு பக்கமும் மாற்றுங்கள்.',
      'இடுப்பு மற்றும் கால் தசைகளைத் தளர்த்த மெதுவான லஞ்ச் நீட்சி செய்து கால்களை மாற்றுங்கள்.',
      '4 வினாடி மூச்சு உள்ளிழுத்து 6 வினாடி வெளியிடும் பயிற்சியுடன் முடியுங்கள்.',
    ],
    commonMistake: 'Skipping recovery or pushing stretches into pain.',
    commonMistakeTa: 'மீட்பு நாளைத் தவிர்ப்பது அல்லது வலி வரும் அளவுக்கு நீட்டுவது.',
    timerPreset: null,
  },
  {
    day: 15,
    isRecovery: false,
    title: 'Pivot',
    titleTa: 'பிவட்',
    goal: 'Spin on the ball of your front foot to create a new angle.',
    goalTa: 'முன் காலின் விரல் பகுதியில் சுழன்று புதிய கோணத்தை உருவாக்குங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['pivot'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Keep your hands high and place firm weight on the ball of your left foot.',
      'Swing your right foot around behind you in an arc while your left foot stays planted.',
      'Settle into a balanced stance facing your new angle without crossing your feet.',
    ],
    stepsTa: [
      'கைகளை மேலே வைத்து முன் காலின் விரல் பகுதியில் எடையை ஊன்றுங்கள்.',
      'முன் கால் ஊன்றியிருக்க, பின் காலை பின்னால் வட்டமாக சுற்றி நகர்த்துங்கள்.',
      'கால்களைக் குறுக்கிடாமல் புதிய கோணத்தில் சமநிலையான நிலைப்பாட்டில் நில்லுங்கள்.',
    ],
    commonMistake: 'Pivoting on a flat heel or letting the feet end up too close together.',
    commonMistakeTa: 'குதிகாலில் சுழல்வது அல்லது கால்கள் மிக நெருக்கமாக முடிவது.',
    southpawTip: 'Pivot off your front foot to stay outside an orthodox opponent’s power hand.',
    southpawTipTa: 'ஆர்த்தடாக்ஸ் எதிராளியின் வலுவான கையிலிருந்து விலகி இருக்க முன் காலில் பிவட் செய்யுங்கள்.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 16,
    isRecovery: false,
    title: 'Lead hook, then pivot',
    titleTa: 'லீட் ஹூக், பிறகு பிவட்',
    goal: 'Use the lead hook momentum to pivot cleanly off the line.',
    goalTa: 'லீட் ஹூக்கின் வேகத்தைப் பயன்படுத்தி நேர்கோட்டிலிருந்து பிவட் செய்து விலகுங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['lead-hook', 'pivot'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Throw a tight lead hook with your rear hand guarding your cheek.',
      'Pull the lead hand back to your face while keeping weight on the ball of your front foot.',
      'Swing your back foot round into a crisp pivot and hold your guard.',
    ],
    stepsTa: [
      'பின் கை கன்னத்தைக் காக்க, இறுக்கமான லீட் ஹூக் அடியுங்கள்.',
      'முன் காலின் விரல் பகுதியில் எடை இருக்க, முன் கையை முகத்திற்குத் திரும்பக் கொண்டு வாருங்கள்.',
      'பின் காலை சுற்றி பிவட் செய்து கார்டில் உறுதியாக நில்லுங்கள்.',
    ],
    commonMistake: 'Dropping your guard while spinning into the pivot.',
    commonMistakeTa: 'பிவட் செய்து சுழலும்போது கார்டை கீழே இறக்குவது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 17,
    isRecovery: false,
    title: 'Rear uppercut',
    titleTa: 'ரியர் அப்பர்கட்',
    goal: 'Drive upward from the rear hip with a compact bent arm.',
    goalTa: 'பின் இடுப்பின் உந்துதலுடன் குறுகிய மடக்கிய கையால் ரியர் அப்பர்கட் அடியுங்கள்.',
    warmupId: 'warmup-shoulder-rolls',
    moves: ['rear-uppercut'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Bend your knees slightly and keep your lead hand glued to your cheek.',
      'Turn your rear palm toward you and drive your rear hip upward through a compact arc.',
      'Stop at chin height and snap your rear hand straight back to your cheek.',
    ],
    stepsTa: [
      'முழங்கால்களை சிறிது மடக்கி முன் கையை கன்னத்தில் ஒட்டி வைத்திருங்கள்.',
      'பின் உள்ளங்கையை உங்களைப் பார்த்தபடி திருப்பி, பின் இடுப்பை மேல்நோக்கி உந்தி அடியுங்கள்.',
      'தாடை உயரத்தில் நிறுத்தி பின் கையை உடனே கன்னத்திற்குத் திரும்ப எடுங்கள்.',
    ],
    commonMistake: 'Dropping the rear hand down to the thigh before swinging upward.',
    commonMistakeTa: 'மேல்நோக்கி அடிக்கும் முன் பின் கையை தொடை வரை கீழே இறக்குவது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 18,
    isRecovery: false,
    title: 'Lead uppercut, then cross',
    titleTa: 'லீட் அப்பர்கட், பிறகு கிராஸ்',
    goal: 'Pop the target up with the lead uppercut and follow with a straight cross.',
    goalTa: 'லீட் அப்பர்கட் அடித்து தொடர்ந்து நேர் கிராஸ் அடியுங்கள்.',
    warmupId: 'warmup-arm-circles',
    moves: ['lead-uppercut', 'cross'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Take a small knee bend and drive a short lead uppercut with your palm facing you.',
      'Snap your lead hand straight back to your cheek as your rear hip turns forward.',
      'Fire a straight rear cross down the middle and reset to guard.',
    ],
    stepsTa: [
      'முழங்காலை சிறிது மடக்கி, உள்ளங்கை உங்களைப் பார்த்தபடி குறுகிய லீட் அப்பர்கட் அடியுங்கள்.',
      'பின் இடுப்பு சுழலும்போது முன் கையை கன்னத்திற்குத் திரும்பக் கொண்டு வாருங்கள்.',
      'நடுவில் நேர் கிராஸ் அடித்து கார்டு நிலைக்குத் திரும்புங்கள்.',
    ],
    commonMistake: 'Leaning backward on the uppercut so the cross has no power.',
    commonMistakeTa: 'அப்பர்கட் அடிக்கும்போது பின்னால் சாய்ந்து கிராஸின் வலிமையைக் குறைப்பது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 19,
    isRecovery: false,
    title: 'Parry the jab, then return a jab',
    titleTa: 'ஜாப்பைப் பாரி செய்து எதிர் ஜாப்',
    goal: 'Deflect the jab with a small rear-hand tap and counter immediately.',
    goalTa: 'பின் கையால் சிறிய தட்டு தட்டி விலக்கி உடனே எதிர் ஜாப் அடியுங்கள்.',
    warmupId: 'warmup-shoulder-rolls',
    moves: ['parry', 'jab'],
    cooldownIds: ['cooldown-breathing'],
    steps: [
      'Keep both hands up by your cheeks in a calm, balanced stance.',
      'Make a small compact tap near your face with your rear palm without reaching forward.',
      'Return your rear hand to your cheek as you fire a fast lead jab straight back.',
    ],
    stepsTa: [
      'இரு கைகளும் கன்னத்தின் அருகே இருக்க அமைதியான சமநிலை நிலைப்பாட்டில் நில்லுங்கள்.',
      'கையை முன்னால் நீட்டாமல் முகத்தின் அருகே பின் உள்ளங்கையால் சிறிய தட்டு தட்டி விலக்குங்கள்.',
      'பின் கை கன்னத்திற்குத் திரும்பும்போது வேகமான முன் கை ஜாப்பை எதிர் அடியுங்கள்.',
    ],
    commonMistake: 'Reaching far out to swat the punch and leaving your face open.',
    commonMistakeTa: 'குத்தைத் தடுக்க கையை தூரமாக நீட்டி முகத்தைத் திறந்து வைப்பது.',
    southpawTip: 'Parry an orthodox jab with your lead or rear hand without over-reaching, then snap your jab.',
    southpawTipTa: 'ஆர்த்தடாக்ஸ் ஜாப்பை கையை நீட்டாமல் சிறிய தட்டால் விலக்கி, உடனே உங்கள் ஜாப்பை அடியுங்கள்.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 20,
    isRecovery: false,
    title: 'Jab-rear uppercut-lead hook',
    titleTa: 'ஜாப்-ரியர் அப்பர்கட்-லீட் ஹூக்',
    goal: 'Combine straight, vertical, and curved punches in one rhythm.',
    goalTa: 'நேர், மேல்நோக்கிய மற்றும் வளைந்த குத்துகளை ஒரே தாளத்தில் இணைத்து அடியுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab', 'rear-uppercut', 'lead-hook'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Open with a crisp lead jab straight down the middle.',
      'Drive a compact rear uppercut upward from your rear hip while your lead hand guards.',
      'Pivot your front hip into a tight lead hook and return cleanly to guard.',
    ],
    stepsTa: [
      'நடுவில் வேகமான முன் கை ஜாப்புடன் தொடங்குங்கள்.',
      'முன் கை பாதுகாப்பில் இருக்க, பின் இடுப்பிலிருந்து குறுகிய ரியர் அப்பர்கட் அடியுங்கள்.',
      'முன் இடுப்பை சுழற்றி இறுக்கமான லீட் ஹூக் அடித்து கார்டுக்குத் திரும்புங்கள்.',
    ],
    commonMistake: 'Rushing the uppercut and forgetting to keep the opposite hand at the cheek.',
    commonMistakeTa: 'அப்பர்கட்டை அவசரமாக அடித்து மற்ற கையை கன்னத்தில் வைக்க மறப்பது.',
    timerPreset: { rounds: 4, roundSec: 120, restSec: 45 },
  },
  {
    day: 21,
    isRecovery: true,
    title: 'Recovery: stretch and breathing',
    titleTa: 'ஓய்வு மற்றும் மீட்பு: நீட்சி மற்றும் மூச்சுப் பயிற்சி',
    goal: 'Reset your joints and breathing before the final week.',
    goalTa: 'இறுதி வாரத்திற்கு முன் மூட்டுகளையும் மூச்சையும் புத்துணர்ச்சிப்படுத்துங்கள்.',
    warmupId: null,
    moves: [],
    cooldownIds: ['cooldown-shoulder-stretch', 'cooldown-hip-calf', 'cooldown-breathing'],
    steps: [
      'Hold a gentle shoulder stretch across your chest on both sides.',
      'Open your hips and calves with a slow lunge on your left side, then your right side.',
      'Take 10 slow breaths: 4 counts in through your nose, 6 counts out.',
    ],
    stepsTa: [
      'இரு தோள்பட்டைகளையும் மார்பின் குறுக்கே மெதுவாக நீட்டிப் பிடியுங்கள்.',
      'இரு பக்கமும் மெதுவான லஞ்ச் நீட்சி செய்து இடுப்பு மற்றும் கால் தசைகளைத் தளர்த்துங்கள்.',
      '10 மெதுவான மூச்சுகள்: 4 எண்ணி உள்ளிழுத்து, 6 எண்ணி வெளியிடுங்கள்.',
    ],
    commonMistake: 'Tensing your shoulders while breathing out.',
    commonMistakeTa: 'மூச்சு வெளியிடும்போது தோள்பட்டைகளை இறுக்கமாக வைத்திருப்பது.',
    timerPreset: null,
  },
  {
    day: 22,
    isRecovery: false,
    title: 'Jab to the body',
    titleTa: 'உடலுக்கு ஜாப்',
    goal: 'Change levels with your knees to jab straight to the body.',
    goalTa: 'முழங்கால்களை மடக்கி உயரத்தைக் குறைத்து உடலுக்கு நேர் ஜாப் அடியுங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['jab-body'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Bend both knees cleanly to drop your level while keeping your back straight and eyes forward.',
      'Snap your lead hand straight out at body height while your rear hand stays glued to your cheek.',
      'Pull your lead hand back and rise smoothly into your guard.',
    ],
    stepsTa: [
      'முதுகு நேராகவும் கண்கள் முன்னால் பார்த்தபடியும் இருக்க இரு முழங்கால்களையும் மடக்கி இறங்குங்கள்.',
      'பின் கை கன்னத்தில் இருக்க, முன் கையை உடல் உயரத்தில் நேராக அடியுங்கள்.',
      'முன் கையைத் திரும்ப எடுத்து மெதுவாக கார்ட் நிலைக்கு உயருங்கள்.',
    ],
    commonMistake: 'Punching downward from a standing posture and exposing your chin.',
    commonMistakeTa: 'நின்றபடியே கீழ்நோக்கி அடித்து தாடையைத் திறந்து வைப்பது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 23,
    isRecovery: false,
    title: 'Jab to the body, then cross to the head',
    titleTa: 'உடலுக்கு ஜாப், பின் தலைக்கு கிராஸ்',
    goal: 'Mix low and high levels smoothly without losing balance.',
    goalTa: 'சமநிலை இழக்காமல் கீழ் மற்றும் மேல் நிலைகளில் மாற்றி அடியுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab-body', 'cross'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Drop your knees and fire a straight lead jab to the body with eyes looking forward.',
      'Drive up through your legs as your lead hand snaps back to your cheek.',
      'Turn your rear hip and land a straight cross at head height, then reset.',
    ],
    stepsTa: [
      'முழங்கால்களை மடக்கி கண்கள் முன்னால் பார்த்தபடி உடலுக்கு நேர் ஜாப் அடியுங்கள்.',
      'முன் கை கன்னத்திற்குத் திரும்பும்போது கால்களால் மேல்நோக்கி எழுந்து வாருங்கள்.',
      'பின் இடுப்பை சுழற்றி தலை உயரத்தில் நேர் கிராஸ் அடித்து கார்டுக்குத் திரும்புங்கள்.',
    ],
    commonMistake: 'Looking down at the body target instead of keeping eyes forward.',
    commonMistakeTa: 'முன்னால் பார்க்காமல் கீழே பார்த்துக் கொண்டு அடிப்பது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 24,
    isRecovery: false,
    title: 'Roll under, then lead hook',
    titleTa: 'கீழ் ரோல் செய்து லீட் ஹூக்',
    goal: 'Bend your knees in a smooth U-shape under a hook and counter.',
    goalTa: 'முழங்கால்களை U வடிவில் மடக்கி ஹூக்கின் கீழ் தப்பித்து லீட் ஹூக் எதிர் அடியுங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['roll', 'lead-hook'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Bend your knees in a smooth U-shape while keeping your back upright and hands at your cheeks.',
      'Keep your eyes forward as you rise up onto your front side.',
      'Uncoil your front hip into a crisp lead hook, then snap back to guard.',
    ],
    stepsTa: [
      'முதுகு நேராகவும் கைகள் கன்னத்திலும் இருக்க முழங்கால்களை U வடிவில் மடக்கி இறங்குங்கள்.',
      'கண்கள் முன்னால் பார்த்தபடி முன் பக்கமாக எழுந்து வாருங்கள்.',
      'முன் இடுப்பை சுழற்றி வேகமான லீட் ஹூக் அடித்து கார்டுக்குத் திரும்புங்கள்.',
    ],
    commonMistake: 'Bending forward at the waist and looking at the floor during the roll.',
    commonMistakeTa: 'ரோல் செய்யும்போது இடுப்பில் குனிந்து தரையைப் பார்ப்பது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 25,
    isRecovery: false,
    title: 'Rear hook, high guard',
    titleTa: 'ரியர் ஹூக் மற்றும் ஹை கார்ட்',
    goal: 'Throw a compact rear hook and close immediately into a high guard.',
    goalTa: 'குறுகிய ரியர் ஹூக் அடித்து உடனே இறுக்கமான ஹை கார்ட் தடுப்புக்கு மாறுங்கள்.',
    warmupId: 'warmup-shoulder-rolls',
    moves: ['rear-hook', 'high-guard'],
    cooldownIds: ['cooldown-shoulder-stretch'],
    steps: [
      'Lift your rear heel, turn your rear hip, and swing a compact rear hook with lead hand at your cheek.',
      'Snap your rear hand back and raise both hands tight onto your forehead.',
      'Pull your elbows in close and peer over your knuckles before resetting.',
    ],
    stepsTa: [
      'முன் கை கன்னத்தில் இருக்க, பின் குதிகாலை உயர்த்தி இடுப்பை சுழற்றி ரியர் ஹூக் அடியுங்கள்.',
      'பின் கையைத் திரும்ப எடுத்து இரு கைகளையும் நெற்றியில் இறுக்கமாக உயர்த்துங்கள்.',
      'முழங்கைகளை உள்ளே நெருக்கமாக வைத்து கைகளுக்கு மேல் பார்த்தபடி தயாராக இருங்கள்.',
    ],
    commonMistake: 'Swinging the rear hook wide and leaving your chin exposed.',
    commonMistakeTa: 'ரியர் ஹூக்கை அகலமாக வீசி தாடையைத் திறந்து வைப்பது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 26,
    isRecovery: false,
    title: 'Cross to the body, then lead hook to the head',
    titleTa: 'உடலுக்கு கிராஸ், பின் தலைக்கு லீட் ஹூக்',
    goal: 'Drop into a rear body cross and rise into a sharp lead hook.',
    goalTa: 'கீழே இறங்கி உடலுக்கு கிராஸ் அடித்து மேலே எழுந்து லீட் ஹூக் அடியுங்கள்.',
    warmupId: 'warmup-arm-circles',
    moves: ['cross-body', 'lead-hook'],
    cooldownIds: ['cooldown-hip-calf'],
    steps: [
      'Bend your knees and drive a straight rear cross to the body with your lead hand high at your cheek.',
      'Pull the rear hand straight back to your cheek as you rise up.',
      'Pivot your front foot and hip into a head-height lead hook, then reset.',
    ],
    stepsTa: [
      'முன் கை முகத்தைப் பாதுகாக்க, முழங்கால்களை மடக்கி உடலுக்கு நேர் கிராஸ் அடியுங்கள்.',
      'மேலே எழும்போது பின் கையை நேராக கன்னத்திற்குத் திரும்பக் கொண்டு வாருங்கள்.',
      'முன் காலையும் இடுப்பையும் சுழற்றி தலை உயரத்தில் லீட் ஹூக் அடித்து கார்டுக்குத் திரும்புங்கள்.',
    ],
    commonMistake: 'Dropping the lead hand while throwing the cross to the body.',
    commonMistakeTa: 'உடலுக்கு கிராஸ் அடிக்கும்போது முன் கையை கீழே இறக்குவது.',
    timerPreset: { rounds: 3, roundSec: 120, restSec: 45 },
  },
  {
    day: 27,
    isRecovery: false,
    title: 'Jab-cross-roll-cross',
    titleTa: 'ஜாப்-கிராஸ்-ரோல்-கிராஸ்',
    goal: 'Blend offence and defence in one flowing four-beat sequence.',
    goalTa: 'தாக்குதல் மற்றும் தற்காப்பை ஒரே சீரான நான்கு கட்ட வரிசையில் இணைத்து பழகுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab', 'cross', 'roll', 'cross'],
    cooldownIds: ['cooldown-breathing'],
    steps: [
      'Throw a sharp lead jab and rear cross, bringing both hands straight back to your cheeks.',
      'Roll smoothly under an imaginary hook by bending your knees in a U-shape.',
      'Rise out of the roll, turn your rear hip, and fire a second crisp cross.',
    ],
    stepsTa: [
      'வேகமான ஜாப் மற்றும் கிராஸ் அடித்து இரு கைகளையும் கன்னத்திற்குத் திரும்பக் கொண்டு வாருங்கள்.',
      'முழங்கால்களை U வடிவில் மடக்கி கற்பனை ஹூக்கின் கீழ் சீராக ரோல் செய்யுங்கள்.',
      'ரோலில் இருந்து எழுந்து பின் இடுப்பை சுழற்றி இரண்டாவது கூர்மையான கிராஸ் அடியுங்கள்.',
    ],
    commonMistake: 'Pausing after the roll instead of firing the counter cross smoothly.',
    commonMistakeTa: 'ரோல் முடிந்ததும் தாமதித்து எதிர் கிராஸ் அடிப்பது.',
    timerPreset: { rounds: 4, roundSec: 120, restSec: 45 },
  },
  {
    day: 28,
    isRecovery: true,
    title: 'Recovery: stretch and breathing',
    titleTa: 'ஓய்வு மற்றும் மீட்பு: நீட்சி மற்றும் மூச்சுப் பயிற்சி',
    goal: 'Stay fresh and loose for the final two days of the plan.',
    goalTa: 'திட்டத்தின் இறுதி இரண்டு நாட்களுக்கு உடலைப் புத்துணர்ச்சியாக வைத்திருங்கள்.',
    warmupId: null,
    moves: [],
    cooldownIds: ['cooldown-shoulder-stretch', 'cooldown-hip-calf', 'cooldown-breathing'],
    steps: [
      'Stretch both shoulders slowly across your chest without bouncing.',
      'Hold a gentle hip and calf lunge with your left foot forward, then your right foot forward.',
      'Close with calm nose inhales (4 counts) and slow exhales (6 counts).',
    ],
    stepsTa: [
      'இரு தோள்பட்டைகளையும் குலுக்காமல் மார்பின் குறுக்கே மெதுவாக நீட்டுங்கள்.',
      'இரு கால்களுக்கும் மெதுவான இடுப்பு மற்றும் கால் தசை லஞ்ச் நீட்சி செய்யுங்கள்.',
      '4 எண்ணி மூக்கால் உள்ளிழுத்து 6 எண்ணி மெதுவாக வெளியிட்டு முடியுங்கள்.',
    ],
    commonMistake: 'Treating recovery as a hard workout instead of letting muscles recover.',
    commonMistakeTa: 'மீட்பு நாளை கடினமான பயிற்சியாகச் செய்வது.',
    timerPreset: null,
  },
  {
    day: 29,
    isRecovery: false,
    title: 'Freestyle shadow boxing',
    titleTa: 'சுதந்திர ஷேடோ பாக்சிங்',
    goal: 'Mix any punches, footwork, and defence from days 1 to 27 freely.',
    goalTa: 'நாள் 1 முதல் 27 வரை கற்ற குத்துகள், கால் நகர்வு மற்றும் தற்காப்பைச் சேர்த்து சுதந்திரமாகப் பழகுங்கள்.',
    warmupId: 'warmup-shadow-footwork',
    moves: ['jab', 'cross', 'lead-hook', 'slip', 'pivot'],
    cooldownIds: ['cooldown-breathing'],
    steps: [
      'Stay light on your feet and open combinations with your lead jab.',
      'Mix head and body punches with slips, rolls, parries, and pivots from days 1 to 27.',
      'Always finish each exchange with defence or a clean step out.',
    ],
    stepsTa: [
      'கால்களில் இலகுவாக இருந்து முன் கை ஜாப்புடன் காம்போக்களைத் தொடங்குங்கள்.',
      'நாள் 1 முதல் 27 வரை கற்ற தலை, உடல் குத்துகளுடன் ஸ்லிப், ரோல், பாரி மற்றும் பிவட் சேருங்கள்.',
      'ஒவ்வொரு தாக்குதலையும் தற்காப்பு அல்லது பாதுகாப்பான பின்வாங்கலுடன் முடியுங்கள்.',
    ],
    commonMistake: 'Throwing nonstop punches without moving your feet or resetting your guard.',
    commonMistakeTa: 'கால் நகர்வு மற்றும் கார்ட் மீட்டெடுப்பு இல்லாமல் தொடர்ந்து குத்துகளை மட்டும் வீசுவது.',
    timerPreset: { rounds: 4, roundSec: 120, restSec: 60 },
  },
  {
    day: 30,
    isRecovery: false,
    title: 'Final day: all skills showcase',
    titleTa: 'இறுதி நாள்: முழு திறன் பயிற்சி',
    goal: 'Put everything together with one focus theme per round across 5 rounds.',
    goalTa: '5 சுற்றுகளிலும் ஒரு சுற்றுக்கு ஒரு கருப்பொருளாக அனைத்து திறன்களையும் சேர்த்துப் பழகுங்கள்.',
    warmupId: 'warmup-jumping-jacks',
    moves: ['jab', 'cross', 'lead-hook', 'rear-uppercut', 'high-guard'],
    cooldownIds: ['cooldown-shoulder-stretch', 'cooldown-breathing'],
    steps: [
      'Round 1: crisp jab-cross and footwork; Round 2: lead and rear hooks with pivots.',
      'Round 3: uppercuts and body shots; Round 4: slips, rolls, parries, and high guard.',
      'Round 5: put every punch, step, and defence together with steady breathing.',
    ],
    stepsTa: [
      'சுற்று 1: ஜாப்-கிராஸ் மற்றும் கால் நகர்வு; சுற்று 2: லீட், ரியர் ஹூக் மற்றும் பிவட்.',
      'சுற்று 3: அப்பர்கட் மற்றும் உடல் குத்துகள்; சுற்று 4: ஸ்லிப், ரோல், பாரி மற்றும் ஹை கார்ட்.',
      'சுற்று 5: சீரான மூச்சுடன் அனைத்து குத்துகள், நகர்வுகள் மற்றும் தற்காப்பை இணைத்து அடியுங்கள்.',
    ],
    commonMistake: 'Starting round 1 too fast and dropping your hands by round 4.',
    commonMistakeTa: 'முதல் சுற்றில் மிக வேகமாகத் தொடங்கி 4-வது சுற்றில் கைகளை கீழே இறக்குவது.',
    timerPreset: { rounds: 5, roundSec: 120, restSec: 60 },
  },
];

export function getThirtyDayPlanDay(dayNumber: number): ThirtyDayPlanDay | undefined {
  return THIRTY_DAY_PLAN.find((d) => d.day === dayNumber);
}

/**
 * Returns the ordered frames to play for a day's looping demo.
 * - For recovery days: combines the existing cool-down drill frames.
 * - For training days: returns frames ONLY when every move in day.moves is mediaReady.
 *   When any move has mediaReady === false, returns [] so no partial or placeholder image is shown.
 */
export function getDayDemoFrames(day: ThirtyDayPlanDay): string[] {
  if (day.isRecovery) {
    const frames: string[] = [];
    for (const cid of day.cooldownIds) {
      const drill = FREE_DRILLS.find((d) => d.id === cid);
      if (drill) frames.push(...drill.frames);
    }
    return frames;
  }
  if (day.moves.length === 0) return [];
  const allReady = day.moves.every((id) => MOVE_LIBRARY[id]?.mediaReady);
  if (!allReady) return [];
  const frames: string[] = [];
  for (const id of day.moves) {
    frames.push(...MOVE_LIBRARY[id].frames);
  }
  return frames;
}

export function getDaySteps(
  day: ThirtyDayPlanDay,
  stance: Stance,
  language: Language = 'en',
): string[] {
  if (language === 'ta') {
    return [...day.stepsTa];
  }
  return stance === 'southpaw' ? day.steps.map(swapLeftRight) : [...day.steps];
}

export function getDayTitle(day: ThirtyDayPlanDay, language: Language = 'en'): string {
  return language === 'ta' ? day.titleTa : day.title;
}

export function getDayGoal(day: ThirtyDayPlanDay, language: Language = 'en'): string {
  return language === 'ta' ? day.goalTa : day.goal;
}

export function getDayCommonMistake(day: ThirtyDayPlanDay, language: Language = 'en'): string {
  return language === 'ta' ? day.commonMistakeTa : day.commonMistake;
}

export function getDaySouthpawTip(
  day: ThirtyDayPlanDay,
  stance: Stance,
  language: Language = 'en',
): string | null {
  if (stance !== 'southpaw' || !day.southpawTip) return null;
  return language === 'ta' && day.southpawTipTa ? day.southpawTipTa : day.southpawTip;
}
