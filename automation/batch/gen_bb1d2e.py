from lib import *
import datetime
# Dashboard Generate request gen-20261023164017-bb1d2e: "the final night where he faces 10 of his most feared monsters".
# A standalone finale: ten doors, one for each creature of the series, each beaten by the rule that saved you that night.
LOG_F=["THE LAST NIGHT","ONE DOOR AT A TIME.","KEEP EVERY OLD RULE.","WALK, NEVER RUN."]
WALK=lambda: CR("you walk to the next door")
scenes=[
 ("hallway","Ten doors, and you have survived every one. Tonight they are all open, and all ten things are waiting.","1:00",C('stand','worried','lookUp','w9')),
 ("logbook","On the floor is a note in your own handwriting, from a night you do not remember writing it.","1:01",PR(date="IN YOUR OWN HANDWRITING",lines=LOG_F,revealFrom=1,writeAt="w6")),
 ("door","Rule one. Go through the doors in order, one at a time.","1:01",R(1,"ONE DOOR AT A TIME"),PR(light="slit")),
 ("face","Rule two. Behind each door, keep the rule that saved you there.","1:02",R(2,"KEEP EVERY OLD RULE")),
 ("hallway","Rule three. Whatever follows you, walk. Never run.","1:02",R(3,"WALK, NEVER RUN")),
 ("woods","Rule two, door one. Hollow Pines. The antlered thing knocks on the trees. Knock. Knock. You do not knock back.","1:04",P(2),K("the first creature tests whether you remember its rule",2,'close'),PR(creature="mid",form="antlers",cabin=True)),
 ("window","Door two. Toby's tall friend, pressed against the curtain. Goodnight, you say, and nothing else.","1:06",PR(shut=True,creature=True,creatureAt="w3")),
 ("woods","Door three. Blackwater. The crying in the trees. You hold your breath, and you do not follow it.","1:08",PR(creature="far",eyesOnly=True,form="hollow",fire=True)),
 ("elevator","Door four. The lift stops at floor nine, and the doors slide open. You take the stairs.","1:10",PR(floor="9",open=True)),
 ("cabin","Door five. The hut in the snow, and a head at the window, waiting for you to sleep. You stare it down.","1:12",PR(peek="face",peekAt="w8",fire=False)),
 ("street","Door six. Mile forty, and a white tow truck. You stay in the car.","1:14",PR(tall=True,headTurn=40)),
 ("closet","Door seven. The attic closet, open a crack. You close it without looking inside.","1:16",PR(open=True),FX("shake","w10")),
 ("mirror","Door eight. The steam on the mirror asks if it can come out. You write no.","1:18",PR(text="NO")),
 ("stairwell","Door nine. The cupboard under the stairs knocks three times. You knock twice, and it settles.","1:20",PR(flicker=True)),
 ("hallway","Door ten. The seventh door on the landing knocks. Knock. Knock. You walk away from it.","1:22",K("the last creature wants an answer",2,'behind'),C('walk','worried')),
 ("hallway","Behind you, all ten of them have stepped out of their doors. And they are following you.","1:22",FX("lightFlicker","w4")),
 ("looming","They fill the corridor, ten feet tall, every one of them, close enough to touch.","1:23",PR(setting="room",form="hollow",leanAt="w8",lean=0.4)),
 ("face","Rule three. Walk, never run. You walk, and they walk with you, step for step.","1:23",P(3)),
 ("door","At the end of the corridor is an eleventh door. Your name is on it, in your own handwriting.","1:24",PR(light="cone")),
 ("door","Rule one. One door at a time. You open it.","1:25",P(1),FX("doorOpen","w6"),PR(light="cone")),
 ("bedroom","And you wake in your own bed at half past six, with the sun coming in.","6:30",CR("the night ends when you step through"),PR(bedOccupied=True)),
 ("window","On the glass, ten feet up, are ten long handprints. And in the middle, one small one. Yours.","6:31"),
]
pl=poll("DREAM OR REAL?","Was it a dream, or did they walk you home? Dream, or real?","DREAM","bed","REAL","eye")
k=kit("midnight","amber","rise","stamp","home","breath","hoodie","drone","s3")
ser={"tag":"THE LAST NIGHT","night":81,"unit":"TEN DOORS","nextTime":"1:15 PM","part":1,"arc":"complete","style":k['grade'],"kit":k}
build("g-bb1d2e", ser, "constraint", scenes, pl, "Tomorrow at one fifteen, you find out what the studio has written next.")
