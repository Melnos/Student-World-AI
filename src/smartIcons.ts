export function getSmartCategoryIcon(categoryName: string): string {
  const name = categoryName.toLowerCase();
  if (/cours|leçon|module|chapitre/.test(name)) return "menu_book";
  if (/livre|bouquin|roman|ebook|manuel/.test(name)) return "auto_stories";
  if (/note|résumé|fiche|mémo/.test(name)) return "edit_note";
  if (/code|dev|prog|python|js|react|web|info/.test(name)) return "code";
  if (/électro|arduino|esp|robot|circuit|capteur|indus/.test(name)) return "bolt";
  if (/math|calcul|algèbre|physique|stat/.test(name)) return "functions";
  if (/méca|solidworks|3d|cad|conception/.test(name)) return "settings";
  if (/ia|ai|data|ml|neural/.test(name)) return "smart_toy";
  if (/examen|sujet|devoir|concours|tp|td/.test(name)) return "target";
  if (/stage|emploi|cv|pro|entreprise/.test(name)) return "work";
  if (/design|ui|logo|art|graph/.test(name)) return "palette";
  return "folder";
}
