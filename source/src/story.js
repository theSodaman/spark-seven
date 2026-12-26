// The story of the Spark Seven. Speakers: 0-6 = heroes (Koa, Pip, Kiko, Rae, Prisma, Zipp, Aegis), 7 = Lumen the guide, 8 = villain (name given per line).
const L = 7, V = 8, NK = 'The Null King';
export const STORY = [
  { // Emberfall Canyon
    intro: [[L, 'Long ago, one great light kept the Seven Realms alive. We called it the Heartspark.'], [L, 'Then the Null King came. He shattered it and scattered the shards, and realm by realm the colours began to fade.'], [L, 'I am Lumen, the last flicker of that light. I searched every realm for heroes brave enough to help. I found seven of you.'],
      [0, 'This is my home, Emberfall. The lava used to sing. Now listen... nothing.'], [L, 'The first shard is close. A guardian called Magmaw protected it, until the Null King\u2019s shade got inside him.'], [1, 'So we bonk the shade out of him and grab the shard. Easy!'], [6, 'Stay together. Follow the golden sparks, and climb where the walls glow.']],
    boss: [[0, 'Magmaw! It\u2019s me, Koa! You taught me to skip stones on the lava lake!'], [V, 'NO... LIGHT... ONLY... NULL.', 'Magmaw'], [2, 'He can\u2019t hear you yet. Watch for the red rings, and jump over his shockwaves!']],
    outro: [[0, 'He\u2019s back! Look, his eyes are warm again.'], [L, 'The Ember Shard! One light returns to the realms.'], [3, 'One down. Pip, where to next?'], [1, 'My forest! Whisperwood! Wait until you see the mushrooms!']],
  },
  { // Whisperwood
    intro: [[1, 'Whisperwood! The trees here are older than... than really, really old things!'], [4, 'The leaves are losing their colour. The shade is spreading faster than I feared.'], [L, 'The Thornmother tends this forest. If she has fallen to the shade, the whole wood will wither.'], [5, 'Scanning... bridges, moving platforms, and a LOT of grumpy shadow blobs. My favourite.']],
    boss: [[1, 'Thornmother? It\u2019s Pip! I brought friends!'], [V, 'LITTLE FOX... RUN... I CANNOT HOLD IT BACK...', 'Thornmother'], [6, 'We are not running. Shields up, team.']],
    outro: [[1, 'She remembers me! She\u2019s blooming again!'], [L, 'The Forest Shard. Two lights shining.'], [2, 'The shade is heading for the city next. My city.'], [3, 'Neon Harbor. Then we had better get there first. Race you!']],
  },
  { // Neon Harbor
    intro: [[3, 'Neon Harbor! Best rooftops in all seven realms. I learned to fly right over there.'], [2, 'And I learned to climb on every one of them. But half the signs have gone dark.'], [L, 'Something called Static is stealing the city\u2019s light, sign by sign.'], [0, 'Then we take it back. Up the walls, over the gaps. Don\u2019t look down!']],
    boss: [[V, 'BZZT. SIGNAL STOLEN. LIGHT DELETED. YOU ARE NEXT.', 'Static'], [3, 'It talks like a broken radio.'], [2, 'Then let\u2019s change the channel.']],
    outro: [[2, 'The signs are coming back on. All of them!'], [L, 'The City Shard. Three lights. The Null King will have felt that.'], [V, 'So. Seven little sparks think they can relight the dark. Come and try.', NK], [5, 'Uh oh. That voice came from the Gearworks. That\u2019s where Aegis and I were built!']],
  },
  { // The Gearworks
    intro: [[5, 'Home sweet home! Every cog here knows my name. Well... they used to.'], [6, 'Overseer Cogg has run these works for a thousand years. He built us to protect them.'], [4, 'And now the shade is running him.'], [L, 'Careful. Everything here moves. Ride the platforms and time your jumps.']],
    boss: [[6, 'Overseer. Stand down. Please.'], [V, 'UNITS ZIPP AND AEGIS. YOU ARE OBSOLETE. PREPARE FOR RECYCLING.', 'Overseer Cogg'], [5, 'Obsolete?! I just got new wheels!']],
    outro: [[6, 'He is himself again. Thank you, all of you.'], [L, 'The Gear Shard. Four lights. Only the heart of the Spire remains.'], [4, 'The Prism Spire. My home. The Null King sits at its very top.'], [0, 'Then that is where we are going. All seven of us.']],
  },
  { // Prism Spire
    intro: [[4, 'The Spire used to scatter colour across every realm. Now look at it.'], [L, 'This is where the Heartspark was broken. And where it can be made whole.'], [1, 'I\u2019m not scared. Okay... I\u2019m a little scared.'], [6, 'Good. Brave is being scared and climbing anyway. Together.']],
    boss: [[V, 'You carried my shards all the way to me. How helpful.', NK], [4, 'They were never yours. Light belongs to everyone.'], [V, 'Then let everyone watch it go out.', NK], [0, 'Spark Seven! Everything we\u2019ve got!']],
    outro: [[V, 'No... the dark was so quiet... so safe...', NK], [L, 'The quiet was never safe. It was only empty.'], [4, 'The Heartspark! It\u2019s whole again!'], [L, 'Look. Emberfall is singing. Whisperwood is blooming. The Harbor is glowing. The Gearworks are turning.'], [3, 'So what do heroes do after saving seven realms?'], [5, 'Easy. We race!'], [L, 'Thank you, Spark Seven. Wherever there is dark, you will be the light.']],
  },
];
