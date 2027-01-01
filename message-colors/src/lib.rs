//! Message Colors: a swatch at the top of a message for each color code it
//! holds. Click (or tap) one to copy its hex code.

mod colors;

use std::{
   cell::RefCell,
   collections::{
      HashMap,
      HashSet,
      VecDeque,
   },
};

use sunbird::plugin::{
   entities::Message,
   gateway::{
      Filter,
      Payload,
      Subscription,
      subscribe,
   },
   host::{
      defer,
      running_on,
   },
   stores,
   types::Platform,
   ui::{
      Decorator,
      Glyph,
      GlyphArt,
      Mounted,
      Piece,
      Rendered,
      add_message_click,
      clicked_decoration,
      copy,
      decorate,
      toast,
   },
};
use sunbird_sdk::{
   Decoration,
   Event,
   Tag,
};

#[derive(sunbird_sdk::Settings)]
struct Options {
   #[setting(
      key = "short",
      title = "Short codes",
      description = "Also show three-character codes like #f6a",
      default = true
   )]
   short: bool,
}

#[derive(Clone, Copy, Tag)]
enum Hook {
   Swatches,
   /// On phones, the swatches of a message with too many for the margin.
   Row,
   Read,
   Changed,
   Deleted,
}

/// Messages whose colors are kept, the oldest dropped first.
const KEPT: usize = 1024;
/// Swatches that fit in the margin of a phone, beside a message with no header.
const MARGIN: usize = 3;
const SWATCH_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/></svg>"#;
/// Phones draw no SVG: the same swatch in white, which they tint.
const SWATCH_PNG: &str = include_str!("swatch.txt");

#[derive(Default)]
struct State {
   decorators: Vec<Decorator>,
   click:      Option<Mounted>,
   hooks:      Vec<Subscription>,
   /// The text of messages that may hold a color, empty for the others.
   texts:      HashMap<u64, String>,
   order:      VecDeque<u64>,
   pending:    HashSet<u64>,
}

thread_local! {
   static STATE: RefCell<State> = RefCell::new(State::default());
}

fn on_phone() -> bool {
   matches!(running_on(), Platform::Android | Platform::Ios)
}

fn remember(id: u64, content: &str) {
   let text = if colors::colors(content, true).is_empty() { "" } else { content };
   STATE.with_borrow_mut(|state| {
      state.pending.remove(&id);
      let old = state.texts.insert(id, text.to_owned());
      if old.is_none() {
         state.order.push_back(id);
         if state.order.len() > KEPT
            && let Some(oldest) = state.order.pop_front()
         {
            state.texts.remove(&oldest);
         }
      }
      // Messages with no color, before and after, have nothing to redraw.
      if old.as_deref().unwrap_or_default() != text
      {
         for decorator in &state.decorators {
            decorator.invalidate(Some(id));
         }
      }
   });
}

fn glyph(rgb: u32) -> Glyph {
   Glyph {
      art:   GlyphArt::Svg(SWATCH_SVG.to_owned()),
      color: Some(0xFF00_0000 | rgb),
      uri:   on_phone().then(|| SWATCH_PNG.to_owned()),
   }
}

fn swatches(tag: Hook, content: &str) -> Option<Rendered> {
   let found = colors::colors(content, Options::load().short);
   let row = on_phone() && found.len() > MARGIN;
   if found.is_empty() || row != matches!(tag, Hook::Row) {
      return None;
   }
   let pieces = if row {
      // Under a message each piece takes a line, so they all go in one.
      vec![Piece {
         text:  String::new(),
         color: None,
         icons: found.into_iter().map(glyph).collect(),
      }]
   } else {
      found
         .into_iter()
         .map(|rgb| {
            Piece {
               text:  "■".to_owned(),
               color: Some(0xFF00_0000 | rgb),
               icons: vec![glyph(rgb)],
            }
         })
         .collect()
   };
   Some(Rendered { pieces, tint: None })
}

struct MessageColors;

#[sunbird_sdk::plugin(
   tags: Hook,
   settings: Options,
   grants: [gateway],
   description: "Color swatches on messages with a color code (#ff66aa, rgb() or hsl()). Click or tap one to copy its code",
   version: "1.0.0",
   author: "Mayu",
   min_sunbird: "0.9.0",
)]
impl Plugin for MessageColors {
   async fn init() -> Result<(), String> {
      // Messages sent in a row have no time of their own. On PC a header piece
      // then goes under the text; on phones only a mark shows there, in the margin.
      let place = if on_phone() { Decoration::MessageMark } else { Decoration::MessageHeader };
      let mut decorators = vec![decorate(Hook::Swatches.into(), place.name(), 0)?];
      if on_phone() {
         decorators.push(decorate(Hook::Row.into(), Decoration::MessageContent.name(), 0)?);
      }
      let click = add_message_click(Hook::Swatches.into())?;
      let all = Filter {
         channel: None,
         guild:   None,
         author:  None,
      };
      let hooks = vec![
         subscribe(Hook::Changed.into(), Event::MessageCreate.name(), all)?,
         subscribe(Hook::Changed.into(), Event::MessageUpdate.name(), all)?,
         subscribe(Hook::Deleted.into(), Event::MessageDelete.name(), all)?,
      ];
      STATE.with_borrow_mut(|state| {
         state.decorators = decorators;
         state.click = Some(click);
         state.hooks = hooks;
      });
      Ok(())
   }

   async fn setting_changed(_key: OptionsKey, _options: Options) {
      STATE.with_borrow(|state| {
         for decorator in &state.decorators {
            decorator.invalidate(None);
         }
      });
   }

   async fn gateway_event(tag: Hook, payload: &Payload) {
      let Some(id) = payload.id() else {
         return;
      };
      if matches!(tag, Hook::Deleted) {
         remember(id, "");
      } else if let Some(content) = payload.content() {
         remember(id, &content);
      }
   }

   async fn deferred(_tag: Hook, id: u64) {
      let message = stores::find_message(id).await;
      // An edit or deletion received during the lookup takes precedence.
      if STATE.with_borrow_mut(|state| state.pending.remove(&id))
         && let Some(content) = message.and_then(|m| m.content())
      {
         remember(id, &content);
      }
   }

   fn render(tag: Hook, id: u64) -> Option<Rendered> {
      if let Some(text) = STATE.with_borrow(|state| state.texts.get(&id).cloned()) {
         return swatches(tag, &text);
      }
      if let Some(text) = stores::drawn_message(id).and_then(|message| message.content()) {
         return swatches(tag, &text);
      }
      if STATE.with_borrow_mut(|state| state.pending.insert(id)) {
         defer(Hook::Read.into(), id);
      }
      None
   }

   fn message_clicked(_tag: Hook, message: &Message) -> bool {
      let Some(hit) = clicked_decoration() else {
         return false;
      };
      let text = message
         .id()
         .and_then(|id| STATE.with_borrow(|state| state.texts.get(&id).cloned()))
         .or_else(|| message.content())
         .unwrap_or_default();
      let found = colors::colors(&text, Options::load().short);
      let picked = if hit.decorator == u32::from(Hook::Row) {
         // The row is one piece, so a tap on it takes them all.
         &found[..]
      } else if hit.decorator == u32::from(Hook::Swatches) {
         found.get(hit.piece as usize).map_or(&[][..], std::slice::from_ref)
      } else {
         return false;
      };
      if picked.is_empty() {
         return false;
      }
      let codes: Vec<String> = picked.iter().map(|rgb| format!("#{rgb:06x}")).collect();
      copy(&codes.join(" "));
      if let [code] = &codes[..] {
         toast(&format!("Copied {code}"));
      } else {
         toast(&format!("Copied {} colors", codes.len()));
      }
      true
   }
}
