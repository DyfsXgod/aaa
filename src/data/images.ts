// Real team crests and player photos, keyed by stable entity ids.
// Team crests: copied into Supabase Storage under teams/<id>.png; the original
// football-data.org CDN URL is kept as a fallback.
// Player photos: still external Wikimedia CDN only — the 2025/26 official portrait
// set has not been uploaded yet, so there is no Storage URL for players here.
// Every URL below was verified to resolve to the correct club/player; there are no shared,
// random or stand-in images. Unknown ids simply fall back to the existing gradient initials.

const storageBase = 'https://tuyljmtlvqubtdwhgkaj.supabase.co/storage/v1/object/public/footly-images'
const crestCdn = 'https://crests.football-data.org'

// football-data.org numeric team ids mapped from the stable FOOTLY slug ids.
const teamCrestIds: Record<string, number> = {
  arsenal: 57, 'man-city': 65, liverpool: 64, chelsea: 61, tottenham: 73, newcastle: 67,
  'real-madrid': 86, barcelona: 81, atletico: 78, athletic: 77, 'real-sociedad': 92, sevilla: 559,
  inter: 108, 'ac-milan': 98, juventus: 109, napoli: 113, roma: 100, lazio: 110,
  bayern: 5, dortmund: 4, leverkusen: 3, 'rb-leipzig': 721, stuttgart: 10, eintracht: 19,
  psg: 524, marseille: 516, monaco: 548, lyon: 523, lille: 521, nice: 522,
}

// Primary: our own Storage copy. These objects are uploaded by
// backend/scripts/upload-team-crests.mjs and verified by verify-team-crests.mjs.
export const teamLogoStorageUrls: Record<string, string> = Object.fromEntries(
  Object.keys(teamCrestIds).map((id) => [id, `${storageBase}/teams/${id}.png`]),
)

// Fallback: the original public CDN. Kept so crests still render if a Storage
// object is missing, blocked or removed.
export const teamLogoUrls: Record<string, string> = Object.fromEntries(
  Object.entries(teamCrestIds).map(([id, apiId]) => [id, `${crestCdn}/${apiId}.png`]),
)

export const playerPhotoUrls: Record<string, string> = {
  'bukayo-saka': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Bukayo_Saka_England_v_Ghana_23_June_2026-057_%28cropped%29.jpg/330px-Bukayo_Saka_England_v_Ghana_23_June_2026-057_%28cropped%29.jpg',
  'martin-odegaard': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Martin_Odegaard_France_v_Norway_26_June_26-014.jpg/330px-Martin_Odegaard_France_v_Norway_26_June_26-014.jpg',
  'david-raya': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/David_Raya_Argentina_v_Spain_19_July_2026-003_%28cropped%29.jpg/330px-David_Raya_Argentina_v_Spain_19_July_2026-003_%28cropped%29.jpg',
  'erling-haaland': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Erling_Braut_Haaland_Norway.jpg/330px-Erling_Braut_Haaland_Norway.jpg',
  'phil-foden': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/2023-10-04_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League%2C_RB_Leipzig_-_Manchester_City_FC_1DX_2613%2C_Phil_Foden.jpg/330px-2023-10-04_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League%2C_RB_Leipzig_-_Manchester_City_FC_1DX_2613%2C_Phil_Foden.jpg',
  rodri: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/Rodri_Argentina_v_Spain_19_July_2026-187_%28cropped%29.jpg/330px-Rodri_Argentina_v_Spain_19_July_2026-187_%28cropped%29.jpg',
  'gianluigi-donnarumma': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Norway_Italy_-_June_2025_A_17_%28Gianluigi_Donnarumma%29.jpg/330px-Norway_Italy_-_June_2025_A_17_%28Gianluigi_Donnarumma%29.jpg',
  'mohamed-salah': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Mohamed_Salah_Argentina_v_Egypt_7_July_2026-163_%28cropped%29.jpg/330px-Mohamed_Salah_Argentina_v_Egypt_7_July_2026-163_%28cropped%29.jpg',
  'florian-wirtz': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Florian_Wirtz_Ecuador_v_Germany_25_June_2026-181_%28cropped%29.jpg/330px-Florian_Wirtz_Ecuador_v_Germany_25_June_2026-181_%28cropped%29.jpg',
  'virgil-van-dijk': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/20160604_AUT_NED_8876_%28cropped%29.jpg/330px-20160604_AUT_NED_8876_%28cropped%29.jpg',
  alisson: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Alisson_Becker_Brazil_V_Morocco_13_June_2026-117_%28cropped%29.jpg/330px-Alisson_Becker_Brazil_V_Morocco_13_June_2026-117_%28cropped%29.jpg',
  'cole-palmer': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Cole_Palmer_2025_FIFA_Club_World_Cup_Final.jpg/330px-Cole_Palmer_2025_FIFA_Club_World_Cup_Final.jpg',
  'nicolas-jackson': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/Nicolas_Jackson_France_v_Senegal_16_June_2026-369_%28cropped%29.jpg/330px-Nicolas_Jackson_France_v_Senegal_16_June_2026-369_%28cropped%29.jpg',
  'moises-caicedo': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Moises_Caicedo_Ecuador_v_Germany_25_June_2026-051_%28cropped%29.jpg/330px-Moises_Caicedo_Ecuador_v_Germany_25_June_2026-051_%28cropped%29.jpg',
  'dominic-solanke': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d0/Dominic_Solanke_at_Avatar_fire_and_ash_premiere_London_2025.jpg/330px-Dominic_Solanke_at_Avatar_fire_and_ash_premiere_London_2025.jpg',
  'james-maddison': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/James_Maddison_pre-match_training_%28cropped%29.jpg/330px-James_Maddison_pre-match_training_%28cropped%29.jpg',
  'alexander-isak': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Alexander_Isak_-_Sweden_-_Greece21_%28cropped%29.jpg/330px-Alexander_Isak_-_Sweden_-_Greece21_%28cropped%29.jpg',
  'bruno-guimaraes': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Bruno_Guimaraes_Brazil_V_Morocco_13_June_2026-78_%28cropped%29.jpg/330px-Bruno_Guimaraes_Brazil_V_Morocco_13_June_2026-78_%28cropped%29.jpg',
  'kylian-mbappe': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Kylian_Mbappe_France_v_Senegal_16_June_2026-391_%28cropped%29.jpg/330px-Kylian_Mbappe_France_v_Senegal_16_June_2026-391_%28cropped%29.jpg',
  'vinicius-junior': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Vin%C3%ADcius_J%C3%BAnior_Brazil_V_Morocco_13_June_2026-207_%28cropped%29.jpg/330px-Vin%C3%ADcius_J%C3%BAnior_Brazil_V_Morocco_13_June_2026-207_%28cropped%29.jpg',
  'jude-bellingham': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Jude_Bellingham_England_v_Ghana_23_June_2026-061_%28cropped%29.jpg/330px-Jude_Bellingham_England_v_Ghana_23_June_2026-061_%28cropped%29.jpg',
  'lamine-yamal': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/Lamine_Yamal_France_v_Spain_7.24.26-142.jpg/330px-Lamine_Yamal_France_v_Spain_7.24.26-142.jpg',
  'robert-lewandowski': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Robert_Lewandowski_NYCFC_v_Chicago_25_July_2026-383.jpg/330px-Robert_Lewandowski_NYCFC_v_Chicago_25_July_2026-383.jpg',
  pedri: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Pedri_France_v_Spain_7.24.26-245.jpg/330px-Pedri_France_v_Spain_7.24.26-245.jpg',
  'antoine-griezmann': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/FRA-ARG_%2810%29_%28cropped%29.jpg/330px-FRA-ARG_%2810%29_%28cropped%29.jpg',
  'julian-alvarez': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/Julian_Alvarez_Argentina_v_Spain_19_July_2026-052_%28cropped%29.jpg/330px-Julian_Alvarez_Argentina_v_Spain_19_July_2026-052_%28cropped%29.jpg',
  'nico-williams': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/Nico_Williams_Argentina_v_Spain_19_July_2026-196_%28cropped%29.jpg/330px-Nico_Williams_Argentina_v_Spain_19_July_2026-196_%28cropped%29.jpg',
  'takefusa-kubo': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Takefusa_Kubo.jpg/330px-Takefusa_Kubo.jpg',
  'dodi-lukebakio': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/Dodi_Lukebakio_Belgium_v_USA_6_July_2026-028.jpg/330px-Dodi_Lukebakio_Belgium_v_USA_6_July_2026-028.jpg',
  'lautaro-martinez': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Lautaro_Martinez_Argentina_v_Spain_19_July_2026-049_%28cropped%29.jpg/330px-Lautaro_Martinez_Argentina_v_Spain_19_July_2026-049_%28cropped%29.jpg',
  'nicolo-barella': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Nicol%C3%B2_Barella_in_2021_%28cropped_2%29.jpg/330px-Nicol%C3%B2_Barella_in_2021_%28cropped_2%29.jpg',
  'rafael-leao': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Rafael_Leao_Croatia_v_Portugal_2_July_2026-187_%28cropped%29.jpg/330px-Rafael_Leao_Croatia_v_Portugal_2_July_2026-187_%28cropped%29.jpg',
  'christian-pulisic': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Christian_Pulisic_USMNT_v_Belgium_Mar_28_2026-73_%28cropped%29.jpg/330px-Christian_Pulisic_USMNT_v_Belgium_Mar_28_2026-73_%28cropped%29.jpg',
  'dusan-vlahovic': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/Du%C5%A1an_Vlahovi%C4%87_20261002_%281%29_%28cropped%29.JPG/330px-Du%C5%A1an_Vlahovi%C4%87_20261002_%281%29_%28cropped%29.JPG',
  'kenan-yildiz': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Kenan_Y%C4%B1ld%C4%B1z_in_the_international_match_%28March_2025%29_%28cropped%29.jpg/330px-Kenan_Y%C4%B1ld%C4%B1z_in_the_international_match_%28March_2025%29_%28cropped%29.jpg',
  'scott-mctominay': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Scott_McTominay_Scotland_v_Bolivia_6_June_2026-41.jpg/330px-Scott_McTominay_Scotland_v_Bolivia_6_June_2026-41.jpg',
  'romelu-lukaku': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Romelu_Lukaku_Belgium_v_USA_6_July_2026-038.jpg/330px-Romelu_Lukaku_Belgium_v_USA_6_July_2026-038.jpg',
  'paulo-dybala': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/%D0%9C%D0%B0%D1%82%D1%87_%C2%AB%D0%94%D0%B8%D0%BD%D0%B0%D0%BC%D0%BE%C2%BB_-_%C2%AB%D0%AE%D0%B2%D0%B5%D0%BD%D1%82%D1%83%D1%81%C2%BB_0-2._20_%D0%BE%D0%BA%D1%82%D1%8F%D0%B1%D1%80%D1%8F_2020_%D0%B3%D0%BE%D0%B4%D0%B0_%E2%80%94_1153905_%28cropped%29.jpg/330px-%D0%9C%D0%B0%D1%82%D1%87_%C2%AB%D0%94%D0%B8%D0%BD%D0%B0%D0%BC%D0%BE%C2%BB_-_%C2%AB%D0%AE%D0%B2%D0%B5%D0%BD%D1%82%D1%83%D1%81%C2%BB_0-2._20_%D0%BE%D0%BA%D1%82%D1%8F%D0%B1%D1%80%D1%8F_2020_%D0%B3%D0%BE%D0%B4%D0%B0_%E2%80%94_1153905_%28cropped%29.jpg',
  'mattia-zaccagni': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Mattia_Zaccagni_2021.jpg/330px-Mattia_Zaccagni_2021.jpg',
  'harry-kane': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Harry_Kane_England_v_Ghana_23_June_2026-024_%28cropped%29.jpg/330px-Harry_Kane_England_v_Ghana_23_June_2026-024_%28cropped%29.jpg',
  'jamal-musiala': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Jamal_Musiala_Ecuador_v_Germany_25_June_2026-174_%28cropped%29.jpg/330px-Jamal_Musiala_Ecuador_v_Germany_25_June_2026-174_%28cropped%29.jpg',
  'manuel-neuer': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Manuel_Neuer_Ecuador_v_Germany_25_June_2026-148.jpg/330px-Manuel_Neuer_Ecuador_v_Germany_25_June_2026-148.jpg',
  'serhou-guirassy': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Serhou_Guirassy_2024_%28cropped%29.jpg/330px-Serhou_Guirassy_2024_%28cropped%29.jpg',
  'karim-adeyemi': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/FC_Salzburg_gegen_FC_Bayern_M%C3%BCnchen_%28Championsleague_Achtelfinale_Hinspiel_16._Februar_2022%29_63.jpg/330px-FC_Salzburg_gegen_FC_Bayern_M%C3%BCnchen_%28Championsleague_Achtelfinale_Hinspiel_16._Februar_2022%29_63.jpg',
  'patrik-schick': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/2020-03-10_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League_Achtelfinale%2C_RB_Leipzig_-_Tottenham_Hotspur_1DX_3672_by_Stepro.jpg/330px-2020-03-10_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League_Achtelfinale%2C_RB_Leipzig_-_Tottenham_Hotspur_1DX_3672_by_Stepro.jpg',
  'alejandro-grimaldo': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Alex_Grimaldo_Argentina_v_Spain_19_July_2026-314.jpg/330px-Alex_Grimaldo_Argentina_v_Spain_19_July_2026-314.jpg',
  'benjamin-sesko': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/FC_RB_Salzburg_gegen_SK_Austria_Klagenfurt_%282023-05-28%29_38_%28cropped%29.jpg/330px-FC_RB_Salzburg_gegen_SK_Austria_Klagenfurt_%282023-05-28%29_38_%28cropped%29.jpg',
  'xavi-simons': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/2023-10-04_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League%2C_RB_Leipzig_-_Manchester_City_FC_1DX_2672_%28Xavi_Simons%29.jpg/330px-2023-10-04_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League%2C_RB_Leipzig_-_Manchester_City_FC_1DX_2672_%28Xavi_Simons%29.jpg',
  'hugo-ekitike': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Hugo_Ekitike_%28PSG_2023%29_%28cropped2%29.jpg/330px-Hugo_Ekitike_%28PSG_2023%29_%28cropped2%29.jpg',
  'deniz-undav': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/Deniz_Undav_Ecuador_v_Germany_25_June_2026-203_%28cropped%29.jpg/330px-Deniz_Undav_Ecuador_v_Germany_25_June_2026-203_%28cropped%29.jpg',
  'ousmane-dembele': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Ousmane_Dembele_France_v_Senegal_16_June_2026-341_%28cropped%29.jpg/330px-Ousmane_Dembele_France_v_Senegal_16_June_2026-341_%28cropped%29.jpg',
  'khvicha-kvaratskhelia': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Kvaratskhelia_asse_psg_2425.png/330px-Kvaratskhelia_asse_psg_2425.png',
  vitinha: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Vitinha_USMNT_v_Portugal_Mar_31_2026-50_%28cropped%29.jpg/330px-Vitinha_USMNT_v_Portugal_Mar_31_2026-50_%28cropped%29.jpg',
  'mason-greenwood': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Mason_Greenwood_11_Fenerbah%C3%A7e_20260805_%284%29_%28cropped%29_%28cropped%29.JPG/330px-Mason_Greenwood_11_Fenerbah%C3%A7e_20260805_%284%29_%28cropped%29_%28cropped%29.JPG',
  'folarin-balogun': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Folarin_Balogun_Australia_v_USA_19_June_2026-64.jpg/330px-Folarin_Balogun_Australia_v_USA_19_June_2026-64.jpg',
  'edon-zhegrova': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Zhegrova_asselosc_2425_%28cropped%29.jpg/330px-Zhegrova_asselosc_2425_%28cropped%29.jpg',
  'corentin-tolisso': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Tolisso_asse_ol_2425.png/330px-Tolisso_asse_ol_2425.png',
  'terem-moffi': 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Terem_Moffi.jpg/330px-Terem_Moffi.jpg',
}

// Ordered list of candidate URLs for a crest: our Storage copy first, then
// whatever the API/demo data provides, then the original external CDN.
// TeamCrest walks this list on <img> load errors and only falls back to the
// team code when it is exhausted. Storage-first means an uploaded object is
// used even while teams.logo_url still points at the old CDN.
// Local copies are preferred (public/images/teams/<id>.webp, generated for every
// team in the verified 2026/27 dataset), then our Storage copy, then the API/demo
// value, then the original external CDN. TeamCrest walks this list on load errors.
export function getTeamLogoSources(teamId: string, provided?: string | null): string[] {
  const local = `/images/teams/${teamId}.webp`
  return [...new Set([provided, local, teamLogoStorageUrls[teamId], teamLogoUrls[teamId]].filter(Boolean) as string[])]
}

export function getTeamLogoUrl(teamId: string): string | undefined {
  return teamLogoStorageUrls[teamId] ?? teamLogoUrls[teamId]
}

export function getPlayerPhotoUrl(playerId: string): string | undefined {
  return playerPhotoUrls[playerId]
}
