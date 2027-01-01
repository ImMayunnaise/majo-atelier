//! Finds the color codes written in a message.

/// Swatches a message gets at most.
const MAX: usize = 6;

/// The colors in `content` as `0xRRGGBB`, in order, each once. `short` also
/// takes three-character codes like `#f6a`.
pub fn colors(content: &str, short: bool) -> Vec<u32> {
   let mut out = Vec::new();
   let mut before = None;
   for (at, c) in content.char_indices() {
      let rest = &content[at..];
      // `page#fff`, `/#fff` and `&#123;` are links and entities, not colors.
      let starts = !before.is_some_and(|b: char| b.is_alphanumeric() || matches!(b, '_' | '&' | '/' | '#' | '-'));
      before = Some(c);
      if !starts {
         continue;
      }
      let found = match c {
         '#' => hex(&rest[1..], short),
         'r' | 'R' => call(rest, "rgb").and_then(|args| rgb(&args)),
         'h' | 'H' => call(rest, "hsl").and_then(|args| hsl(&args)),
         _ => None,
      };
      if let Some(color) = found
         && !out.contains(&color)
      {
         out.push(color);
         if out.len() == MAX {
            break;
         }
      }
   }
   out
}

fn hex(text: &str, short: bool) -> Option<u32> {
   let word: &str = &text[..text.find(|c: char| !c.is_alphanumeric() && c != '_').unwrap_or(text.len())];
   if !word.bytes().all(|b| b.is_ascii_hexdigit()) {
      return None;
   }
   match word.len() {
      // The last two digits of eight are the opacity.
      6 | 8 => u32::from_str_radix(&word[..6], 16).ok(),
      // `#123` is mostly a number: only black is taken without a letter.
      3 if short && (word == "000" || word.bytes().any(|b| b.is_ascii_alphabetic())) => {
         let wide: String = word.chars().flat_map(|c| [c, c]).collect();
         u32::from_str_radix(&wide, 16).ok()
      },
      _ => None,
   }
}

/// The numbers in `name(…)` or `namea(…)`, each with whether it is a percentage.
fn call(text: &str, name: &str) -> Option<Vec<(f64, bool)>> {
   let head = text.get(..name.len())?;
   if !head.eq_ignore_ascii_case(name) {
      return None;
   }
   let rest = &text[name.len()..];
   let rest = rest.strip_prefix(['a', 'A']).unwrap_or(rest).strip_prefix('(')?;
   let inside = &rest[..rest.find(')').filter(|end| *end <= 60)?];
   let args = inside
      .split([',', '/', ' '])
      .filter(|part| !part.is_empty())
      .map(|part| {
         let number = part.strip_suffix('%').or_else(|| part.strip_suffix("deg")).unwrap_or(part);
         let value: f64 = number.parse().ok()?;
         value.is_finite().then_some((value, part.ends_with('%')))
      })
      .collect::<Option<Vec<_>>>()?;
   (3..=4).contains(&args.len()).then_some(args)
}

fn pack(parts: [f64; 3]) -> u32 {
   #[expect(
      clippy::cast_possible_truncation,
      clippy::cast_sign_loss,
      reason = "clamped to a byte"
   )]
   parts.into_iter().fold(0, |all, part| all << 8 | (part.clamp(0.0, 1.0) * 255.0).round() as u32)
}

fn rgb(args: &[(f64, bool)]) -> Option<u32> {
   let part = |i: usize| args.get(i).map(|(n, percent)| n / if *percent { 100.0 } else { 255.0 });
   Some(pack([part(0)?, part(1)?, part(2)?]))
}

fn hsl(args: &[(f64, bool)]) -> Option<u32> {
   let [(hue, _), (s, _), (l, _), ..] = *args else {
      return None;
   };
   let (s, l) = ((s / 100.0).clamp(0.0, 1.0), (l / 100.0).clamp(0.0, 1.0));
   let a = s * l.min(1.0 - l);
   let part = |n: f64| {
      let k = (n + hue.rem_euclid(360.0) / 30.0) % 12.0;
      l - a * (k - 3.0).min(9.0 - k).clamp(-1.0, 1.0)
   };
   Some(pack([part(0.0), part(8.0), part(4.0)]))
}

#[cfg(test)]
mod tests {
   use super::colors;

   #[test]
   fn finds_codes() {
      for (text, want) in [
         ("#ff66aa", vec![0xff66aa]),
         ("j'adore #FF66AA et (#00ff00), `#123456`!", vec![0xff66aa, 0x00ff00, 0x123456]),
         ("**#ff66aa** #FF66AA", vec![0xff66aa]),
         ("#ff66aa80", vec![0xff66aa]),
         ("#f6a #000 #123", vec![0xff66aa, 0]),
         ("rgb(255, 102, 170) RGBA(0 255 0 / 50%)", vec![0xff66aa, 0x00ff00]),
         ("rgb(100%, 0%, 0%)", vec![0xff0000]),
         ("hsl(120, 100%, 50%) hsla(240deg 100% 50% / 0.5) hsl(-120,100%,50%)", vec![0x00ff00, 0x0000ff]),
         ("é#ff66aa émoji 🎨#ff66aa", vec![0xff66aa]),
      ] {
         assert_eq!(colors(text, true), want, "{text}");
      }
   }

   #[test]
   fn leaves_the_rest() {
      for text in [
         "", "#", "#general", "#ff66a", "#ff66aag", "#ff66aa_", "<#123456789012345678>", "&#123456;",
         "https://x.com/page#ff66aa", "https://x.com/#ff66aa", "rgb(", "rgb(1,2)", "rgb(a,b,c)", "hsl(é)",
         "rgb(1,2,3,4,5)", "##ff66aa", "rgé", "hs",
      ] {
         assert!(colors(text, true).is_empty(), "{text}");
      }
      assert!(colors("#f6a", false).is_empty());
   }

   #[test]
   fn stops_at_six() {
      assert_eq!(colors("#000001 #000002 #000003 #000004 #000005 #000006 #000007", true).len(), 6);
   }
}
