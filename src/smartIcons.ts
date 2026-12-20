export function getSmartCategoryIcon(categoryName: string): string {
  const name = categoryName.toLowerCase();
  if (/cours|leçon|module|chapitre/.test(name)) return "📚";
  if (/livre|bouquin|roman|ebook|manuel/.test(name)) return "📖";
  if (/note|résumé|fiche|mémo/.test(name)) return "📝";
  if (/code|dev|prog|python|js|react|web|info/.test(name)) return "💻";
  if (/électro|arduino|esp|robot|circuit|capteur|indus/.test(name)) return "⚡";
  if (/math|calcul|algèbre|physique|stat/.test(name)) return "📐";
  if (/méca|solidworks|3d|cad|conception/.test(name)) return "⚙️";
  if (/ia|ai|data|ml|neural/.test(name)) return "🤖";
  if (/examen|sujet|devoir|concours|tp|td/.test(name)) return "🎯";
  if (/stage|emploi|cv|pro|entreprise/.test(name)) return "💼";
  if (/design|ui|logo|art|graph/.test(name)) return "🎨";
  return "📁";
}
