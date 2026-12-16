// Likes and dislikes (round 16, the roadmap's 1.6): each Sim's favourite food, colour and thing to do, and one thing
// they'd rather not. Data only. Life (life.mjs) reads it: free will is keener on their favourite thing to do and less
// on the one they dislike; talking about favourite things goes better when two share one; a present goes better from
// someone who knows them (friends: it is their favourite). Words: strings.mjs `like.<kind>.<id>`.
//
// `activity` and `dislike` are offer ids (actions.mjs): `KEEN` and `NOT_KEEN` are how much free will cares.
export const LIKES = {
  food: ['pizza', 'pasta', 'curry', 'pancakes', 'soup', 'tacos', 'sushi', 'strawberries', 'chips', 'cake'],
  colour: ['red', 'blue', 'green', 'yellow', 'purple', 'pink', 'orange', 'teal'],
  activity: ['tv', 'read', 'dance', 'feedDucks', 'stargaze', 'cook', 'phone', 'smellFlowers', 'bath', 'study', 'paint', 'playMusic', 'workout', 'tendGarden', 'tinker', 'playPet'],
  dislike: ['washUp', 'tv', 'dance', 'read', 'study', 'stretch', 'cook', 'phone', 'paint', 'playMusic', 'workout', 'tendGarden', 'tinker', 'walkDog']
};
// Round 19: the hobbies that come with skills (skills.mjs): only liked or disliked in a game with skills on.
export const HOBBIES = ['paint', 'playMusic', 'workout', 'tendGarden', 'tinker'];
export const KEEN = 1.5;
export const NOT_KEEN = 0.6;
// What a gift does (social.mjs `gift`): from a friend who knows their favourites (`knows`: friendship at least), it is
// one of them, and the friendship grows by `extra` more.
export const GIFT = { knows: 25, extra: 12 };
// Talking about favourite things (social.mjs `talkLikes`), when they share one: the friendship grows by `extra` more.
export const SHARED = { extra: 10 };

// Round 17: favourite food at the table. An eating offer's dish (`DISHES`); a meal cooked at home (`eat`) is one of
// `MEALS`: the cook's own favourite `cookOwn` of the time (they cook what they love), `perLevel` more a cooking level.
// Eating their favourite gives them `favouriteFood` (needs.mjs). Words: strings.mjs `like.ateFavourite`.
export const DISHES = { eatPizza: 'pizza', eatCake: 'cake' };
export const MEALS = ['pasta', 'curry', 'pancakes', 'soup', 'tacos', 'sushi', 'chips'];
export const FAVOURITE_FOOD = { cookOwn: 0.35, perLevel: 0.05 };
// What finishing `offerId` was, as food (null: not food, or a Sim with no likes: a test URL's, whose dice stay as they were).
export function dishOf(offerId, likes, random, cooking = 0) {
  if (!likes) return null;
  if (DISHES[offerId]) return DISHES[offerId];
  if (offerId !== 'eat') return null;
  if (MEALS.includes(likes.food) && random() < FAVOURITE_FOOD.cookOwn + FAVOURITE_FOOD.perLevel * cooking) return likes.food;
  return MEALS[Math.floor(random() * MEALS.length)];
}
// Round 17: favourite colour, worn. Each colour's swatch on the drawers' look card (looks.mjs CLOTH_COLOURS); wearing it
// anywhere in the outfit gives the `myColour` moodlet while they do, and the card marks it with a heart.
export const COLOUR_HEX = { red: '#c8344a', blue: '#2f6fd0', green: '#3f9b5a', yellow: '#f2c94c', purple: '#7a4fd1', pink: '#e889b5', orange: '#e8873a', teal: '#2a9d9a' };
export const wearsColour = (likes, look) => !!likes && (look?.outfit?.colours ?? []).includes(COLOUR_HEX[likes.colour]);

// A Sim's likes, at random (`random`: the dice), the dislike never their favourite thing to do. `skills`: whether the
// game has skills on (round 19: the hobbies only then).
export function rollLikes(random = Math.random, skills = true) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const open = (list) => (skills ? list : list.filter((id) => !HOBBIES.includes(id)));
  const activity = pick(open(LIKES.activity));
  return { food: pick(LIKES.food), colour: pick(LIKES.colour), activity, dislike: pick(open(LIKES.dislike).filter((d) => d !== activity)) };
}
// Only real ones (a save): null when anything is missing.
export const cleanLikes = (l) => (l && LIKES.food.includes(l.food) && LIKES.colour.includes(l.colour) && LIKES.activity.includes(l.activity) && LIKES.dislike.includes(l.dislike) ? { ...l } : null);
// How keen free will is on an offer.
export const keenOn = (likes, offerId) => (!likes ? 1 : likes.activity === offerId ? KEEN : likes.dislike === offerId ? NOT_KEEN : 1);
// What two Sims both love: [{ kind, id }].
export function shared(a, b) {
  if (!a || !b) return [];
  return ['food', 'colour', 'activity'].filter((k) => a[k] === b[k]).map((k) => ({ kind: k, id: a[k] }));
}
