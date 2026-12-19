// Keys are the English strings. Missing keys fall back to English, so any screen
// can call t('Some text') now and a translation can be added here later.
const translations: Record<string, Record<string, string>> = {
  en: {},
  ur: {
"Development sample claims":"نمونہ دعوے","1-Tap Fill":"ایک بار دبائیں","Paste news claim or excerpt":"خبر کا دعویٰ یا اقتباس درج کریں","Science claim":"سائنسی دعویٰ","Viral Hoax":"وائرل افواہ","Clickbait / Satire":"سنسنی خیز یا طنزیہ مواد","Illustrative sample":"مثالی نمونہ","Show password":"پاس ورڈ دکھائیں","Hide password":"پاس ورڈ چھپائیں","Chat is planned for a future phase.":"چیٹ آئندہ مرحلے میں دستیاب ہوگی۔","Development demo — not a fact-check":"آزمائشی نمونہ — حقائق کی تصدیق نہیں","Analysed text":"تجزیہ شدہ متن","Fact-check sources":"حقائق کی تصدیق کے ذرائع","No evidence or source credibility assessment available.":"کوئی ثبوت یا ذرائع کا جائزہ دستیاب نہیں۔","URL, image, audio and document verification are not available yet.":"لنک، تصویر، آڈیو اور دستاویز کی تصدیق ابھی دستیاب نہیں۔","Paste a headline or article first.":"پہلے سرخی یا مضمون درج کریں۔","Please try again.":"دوبارہ کوشش کریں۔","Logout failed":"لاگ آؤٹ ناکام","Verify your email":"ای میل کی تصدیق کریں","Create your account":"اپنا اکاؤنٹ بنائیں","Return to login":"لاگ ان پر واپس جائیں","Complete preview":"آزمائش مکمل کریں","Submitting…":"جمع ہو رہا ہے…",
"Chat":"چیٹ","Appearance":"ظاہری شکل","Language":"زبان","light":"روشن","dark":"تاریک","system":"سسٹم","Learn":"سیکھیں","Trusted sources":"معتبر ذرائع","About":"تعارف","Privacy":"رازداری","All":"تمام","Verified":"تصدیق شدہ","Misleading":"گمراہ کن","Likely False":"ممکنہ طور پر غلط","Unverified":"غیر تصدیق شدہ","Saved":"محفوظ","Save":"محفوظ کریں","Delete":"حذف کریں","Clear all":"سب حذف کریں","Cancel":"منسوخ","Clear":"صاف کریں","Retry":"دوبارہ کوشش","Login":"لاگ ان","Email":"ای میل","Password":"پاس ورڈ","Confirm password":"پاس ورڈ کی تصدیق","Analyze Credibility":"اعتبار کا تجزیہ","Back":"واپس","No scans match this filter.":"کوئی نتیجہ نہیں ملا۔","Welcome back":"خوش آمدید","Create account":"اکاؤنٹ بنائیں","Forgot password?":"پاس ورڈ بھول گئے؟","Sign up":"رجسٹر کریں","Full name":"پورا نام","Code":"کوڈ","Send code":"کوڈ بھیجیں","Reset password":"پاس ورڈ تبدیل کریں","New password":"نیا پاس ورڈ","Delete history?":"تاریخ حذف کریں؟","This cannot be undone.":"یہ عمل واپس نہیں ہو سکتا۔",
    'Home': 'ہوم', 'Verify': 'تصدیق', 'History': 'تاریخ', 'Reports': 'رپورٹس', 'Profile': 'پروفائل',
    'Dashboard': 'ڈیش بورڈ', 'Verify News': 'خبر کی تصدیق', 'Saved Reports': 'محفوظ رپورٹس',
    'Fact Check Sources': 'فیکٹ چیک ذرائع', 'Language Settings': 'زبان کی ترتیبات',
    'Country Filters': 'ملک کے فلٹرز', 'Notifications': 'اطلاعات', 'Privacy Policy': 'پرائیویسی پالیسی',
    'Help & Support': 'مدد اور معاونت', 'About Application': 'ایپ کے بارے میں', 'Logout': 'لاگ آؤٹ',
  },
  ar: {
    'Home': 'الرئيسية', 'Verify': 'تحقق', 'History': 'السجل', 'Reports': 'التقارير', 'Profile': 'الملف الشخصي',
    'Dashboard': 'لوحة التحكم', 'Verify News': 'التحقق من الأخبار', 'Saved Reports': 'التقارير المحفوظة',
    'Fact Check Sources': 'مصادر التحقق', 'Language Settings': 'إعدادات اللغة',
    'Country Filters': 'مرشحات الدولة', 'Notifications': 'الإشعارات', 'Privacy Policy': 'سياسة الخصوصية',
    'Help & Support': 'المساعدة والدعم', 'About Application': 'حول التطبيق', 'Logout': 'تسجيل الخروج',
  },
  hi: {
    'Home': 'होम', 'Verify': 'सत्यापित करें', 'History': 'इतिहास', 'Reports': 'रिपोर्ट', 'Profile': 'प्रोफ़ाइल',
    'Dashboard': 'डैशबोर्ड', 'Verify News': 'समाचार सत्यापित करें', 'Saved Reports': 'सहेजी गई रिपोर्ट',
    'Fact Check Sources': 'फ़ैक्ट चेक स्रोत', 'Language Settings': 'भाषा सेटिंग',
    'Country Filters': 'देश फ़िल्टर', 'Notifications': 'सूचनाएं', 'Privacy Policy': 'गोपनीयता नीति',
    'Help & Support': 'सहायता और समर्थन', 'About Application': 'ऐप के बारे में', 'Logout': 'लॉग आउट',
  },
  fr: {
    'Home': 'Accueil', 'Verify': 'Vérifier', 'History': 'Historique', 'Reports': 'Rapports', 'Profile': 'Profil',
    'Dashboard': 'Tableau de bord', 'Verify News': 'Vérifier une info', 'Saved Reports': 'Rapports enregistrés',
    'Fact Check Sources': 'Sources de vérification', 'Language Settings': 'Paramètres de langue',
    'Country Filters': 'Filtres par pays', 'Notifications': 'Notifications',
    'Privacy Policy': 'Politique de confidentialité', 'Help & Support': 'Aide et assistance',
    'About Application': "À propos de l'application", 'Logout': 'Déconnexion',
  },
  de: {
    'Home': 'Start', 'Verify': 'Prüfen', 'History': 'Verlauf', 'Reports': 'Berichte', 'Profile': 'Profil',
    'Dashboard': 'Dashboard', 'Verify News': 'Nachrichten prüfen', 'Saved Reports': 'Gespeicherte Berichte',
    'Fact Check Sources': 'Faktencheck-Quellen', 'Language Settings': 'Spracheinstellungen',
    'Country Filters': 'Länderfilter', 'Notifications': 'Benachrichtigungen',
    'Privacy Policy': 'Datenschutzrichtlinie', 'Help & Support': 'Hilfe & Support',
    'About Application': 'Über die App', 'Logout': 'Abmelden',
  },
  es: {
    'Home': 'Inicio', 'Verify': 'Verificar', 'History': 'Historial', 'Reports': 'Informes', 'Profile': 'Perfil',
    'Dashboard': 'Panel', 'Verify News': 'Verificar noticias', 'Saved Reports': 'Informes guardados',
    'Fact Check Sources': 'Fuentes de verificación', 'Language Settings': 'Ajustes de idioma',
    'Country Filters': 'Filtros de país', 'Notifications': 'Notificaciones',
    'Privacy Policy': 'Política de privacidad', 'Help & Support': 'Ayuda y soporte',
    'About Application': 'Acerca de la aplicación', 'Logout': 'Cerrar sesión',
  },
};
export default translations;
