/**
 * Short original activities for the day after a comparison. Each samples one skill in a broad
 * topic. They never enter the national question bank or affect a child's score or mastery.
 */
import type { CompareGrade, CompareScore } from "./compare"

interface Practice {
	readonly ask: string
	readonly lookFor: string
	readonly help: string
}
const activity = (ask: string, lookFor: string, help: string): Practice => ({ ask, lookFor, help })
const examples: Record<CompareGrade, ReadonlyMap<string, Practice>> = {
	4: new Map([
		[
			"Numbers and operations",
			activity(
				"A baker puts 6 rolls in each bag. How many full bags can she fill with 53 rolls? What will be left?",
				"8 full bags and 5 loose rolls. Eight groups of 6 use 48 rolls. The 5 left cannot fill a ninth bag.",
				"Draw circles for bags. Count by sixes as you fill them. Stop before you pass 53.",
			),
		],
		[
			"Measurement",
			activity(
				"One ribbon is 2 meters long. You cut off 75 centimeters. How many centimeters are left?",
				"125 centimeters. Two meters is 200 centimeters, and 200 minus 75 is 125.",
				"Draw two strips and label each 100 cm. Cross out 75 cm on just one strip.",
			),
		],
		[
			"Geometry",
			activity(
				"Draw a rectangle that is twice as long as it is wide. Show every line you could fold it on so the halves match exactly.",
				"Two lines, each joining the middles of opposite sides. A diagonal makes triangles of equal area, but folding on it does not line up the edges.",
				"Cut out a paper rectangle. Try a fold across the middle and a fold from corner to corner. Check the edges.",
			),
		],
		[
			"Data and chance",
			activity(
				"Four children walked 2, 5, 2 and 3 blocks. Draw a dot above a number for each walk. Which distance occurred most often?",
				"Two blocks. There are two dots over 2, one over 3 and one over 5. The tallest stack tells how often a distance occurred.",
				"Write 1 through 5 in a row. Make one dot at a time, crossing off each walk as you use it.",
			),
		],
		[
			"Algebra",
			activity(
				"A pattern starts at 7 and adds 4 each time. What are the next three numbers? Will 30 ever appear? Explain.",
				"11, 15 and 19. Every number stays odd when you add 4, so 30 cannot appear.",
				"Start with seven counters in pairs and one extra. Add two more pairs. What happens to the extra one?",
			),
		],
		[
			"Living things",
			activity(
				"A rabbit hides in a bush and eats grass nearby. What two different needs do the plants meet?",
				"The bush gives shelter or cover from predators. Grass provides food.",
				"Draw the rabbit twice. In one picture it is hungry. In the other a hawk is overhead. What might it do?",
			),
		],
		[
			"Earth and space",
			activity(
				"A puddle is smaller on a warm afternoon. It has not rained, and the ground underneath is waterproof. Where might the water have gone?",
				"Some liquid water may have evaporated into the air as water vapor. The water still exists even when we cannot see it.",
				"Think of a damp towel drying on a line. What is leaving the towel?",
			),
		],
		[
			"Matter, forces and energy",
			activity(
				"Two identical toy cars roll down the same ramp from the same spot. One rolls onto carpet, the other onto smooth tile. Which will probably go farther? Why?",
				"The one on smooth tile. The carpet usually resists the rolling wheels more and slows the car sooner.",
				"Picture pushing a wheeled bag on each surface. Which surface makes it harder to keep moving?",
			),
		],
		[
			"Maps and places",
			activity(
				"On a map, north is up. A bridge is two squares right of the school and a park is one square above the bridge. Give directions from the school to the park by way of the bridge.",
				"Go two squares east, then one square north. Both the turns and the distances matter.",
				"Draw a compass with north at the top and mark the school on a small grid.",
			),
		],
		[
			"How places connect",
			activity(
				"A farm ships fruit to a city over one bridge. The bridge closes for a week. What could change for the farm and for the city?",
				"The farmer might have to take a longer route or delay deliveries. City shops might receive less fruit. Look for a connection between the effects.",
				"Draw the trip from the orchard to the shop. Cross out the bridge and trace another route.",
			),
		],
		[
			"People and the land",
			activity(
				"A hillside loses soil whenever it rains. People plant grass on the slope. How might this change what happens in the next storm?",
				"Roots can hold soil in place and grass can slow water running downhill, so less soil may wash away.",
				"Draw the hill from the side, including the roots underground. Where does rainwater flow?",
			),
		],
		[
			"American history",
			activity(
				"A town's old photo shows horses outside the station. A newer photo of the same street shows buses. What changed? What would you need to know before saying everyone stopped riding horses?",
				"The photos show different ways of traveling. Two views of one street cannot tell us how everyone traveled. Other photos, diaries or records could help.",
				"Point to what each photo would show. Could someone have ridden a horse on a different street?",
			),
		],
		[
			"Being a citizen",
			activity(
				"A playground has no shady place to sit. How could children help the town decide what to do?",
				"One possibility is to ask playground users what they need, then share the answers and a proposal at a town meeting. Accept another peaceful, specific way to take part.",
				"Who uses the playground? Who decides how the town spends money on parks?",
			),
		],
		[
			"How American government began",
			activity(
				"Some colonists objected that Britain's Parliament taxed them even though they could not elect anyone to it. What change were they asking for?",
				"A voice in decisions about taxes through representatives they could choose. Wanting representation does not necessarily mean opposing every tax.",
				"Imagine a class voting on what to buy with everyone's money while one table cannot vote. Whose voice is missing?",
			),
		],
		[
			"What government is for",
			activity(
				"A town uses taxes to repair a bridge. Why might families who never drive across it still benefit?",
				"Delivery trucks, buses or emergency workers may use the bridge to reach them. A shared service can help people indirectly.",
				"Trace how food gets from a farm across the river to a family on this side.",
			),
		],
		[
			"How the government works",
			activity(
				"A town council passes a rule about litter. Town workers put up signs explaining it. Which group made the rule, and which helped carry it out?",
				"The council made the rule. The workers helped put it into effect by telling people about it.",
				"Draw a timeline. What had to happen before anyone knew what to write on the signs?",
			),
		],
		[
			"The US and the world",
			activity(
				"A U.S. company sells apples to Canada and buys Canadian oats. From the U.S. point of view, which food is an import and which is an export?",
				"The oats are an import because they come in. The apples are an export because they go out.",
				"Draw the border and an arrow for each shipment. Stand on the U.S. side and follow the arrows.",
			),
		],
	]),
	8: new Map([
		[
			"Numbers and operations",
			activity(
				"A leaf is 6 × 10⁻² meters long. A tiny seed is 3 × 10⁻⁴ meters long. How many times as long is the leaf? Explain the power of ten.",
				"200 times. Dividing the coefficients gives 2. Subtracting the exponents gives −2 − (−4) = 2, so the ratio is 2 × 10².",
				"Write both lengths in decimal form. How many groups of 0.0003 fit into 0.06?",
			),
		],
		[
			"Measurement",
			activity(
				"A cylinder has radius 3 cm and height 8 cm. Without calculating π, find its volume and explain how the volume changes if only the radius doubles.",
				"The volume is 72π cubic centimeters. The base area is π times the radius squared, so doubling the radius makes the volume four times as large, 288π cubic centimeters.",
				"Sketch the circular base. Compare 3 squared with 6 squared before multiplying by the unchanged height.",
			),
		],
		[
			"Geometry",
			activity(
				"A rectangular garden measures 9 m by 12 m. How much shorter is the straight diagonal than walking along two sides between opposite corners?",
				"The diagonal is 15 m because 9² + 12² = 225. The two sides total 21 m, so the diagonal saves 6 m.",
				"Draw the right triangle. Label the two legs and identify which distance the question asks you to subtract.",
			),
		],
		[
			"Data and chance",
			activity(
				"Four students reported hours of practice and scores as (1, 60), (2, 68), (3, 76) and (4, 84). Describe the pattern. Does it prove that one more hour will raise anyone's score by 8?",
				"In these data each additional hour goes with 8 more points. Four observations show an association. Prior experience or another factor could explain part of it.",
				"Plot the four points. Ask whether the students started with the same skill and whether anyone was tested twice.",
			),
		],
		[
			"Algebra",
			activity(
				"Bike rental A costs 12 dollars plus 3 per hour. Rental B costs 4 dollars plus 5 per hour. When do they cost the same, and which costs less for 6 hours?",
				"12 + 3h = 4 + 5h gives h = 4, when both cost 24 dollars. At 6 hours A costs 30 dollars and B costs 34, so A is cheaper.",
				"Make a table for 0, 2, 4 and 6 hours. Separate each starting fee from the hourly cost.",
			),
		],
		[
			"Living things",
			activity(
				"A drought reduces grass in a meadow. Rabbits eat the grass and hawks hunt the rabbits. Predict a possible change in each animal population and explain why the prediction is uncertain.",
				"Less food may reduce rabbit numbers, leaving less prey for hawks. Hawk numbers could fall locally, but other prey or movement between habitats could change the outcome.",
				"Draw arrows from food to consumer. Add an alternative food source for one consumer. What changes?",
			),
		],
		[
			"Earth and space",
			activity(
				"On the same day in June, a city north of the equator has long days and a city equally far south has short days. Why does Earth's distance from the Sun fail to explain the difference?",
				"Both cities are on the same Earth at essentially the same distance from the Sun. Earth's tilted axis points the Northern Hemisphere toward the Sun in June, giving it more hours of daylight.",
				"Sketch a tilted globe beside a light source. Trace each city's path as the globe turns once.",
			),
		],
		[
			"Matter, forces and energy",
			activity(
				"Two carts start at rest on a level track. One has twice the mass of the other. The same constant net force acts on each for three seconds. Compare their accelerations and final speeds.",
				"The heavier cart has half the acceleration because acceleration equals net force divided by mass. Over the same time from rest it reaches half the speed.",
				"Give the carts masses of 1 kg and 2 kg and use a net force of 4 newtons. Find the speed gained each second.",
			),
		],
		[
			"Maps and places",
			activity(
				"On a map, 2 cm represents 15 km. Two towns are 7 cm apart in a straight line. Estimate the distance and explain why a bus route could be longer.",
				"The straight-line distance is 52.5 km. Roads may follow bends, avoid hills or cross a river at a distant bridge.",
				"Find the distance per centimeter first. Sketch a bend in the road between the endpoints.",
			),
		],
		[
			"How places connect",
			activity(
				"A port cuts freight costs in half after a new rail line opens. Predict one effect on inland factories and one possible cost to a nearby trucking business. Explain both.",
				"Factories might reach more customers or pay less for supplies. The trucking business could lose long-distance freight to rail, though local deliveries might grow. Accept other supported predictions.",
				"Map the old and new trips for one shipment. Which businesses handle each part?",
			),
		],
		[
			"American history",
			activity(
				"A factory owner in 1890 reports rising output. A worker's letter from the same factory describes exhausting shifts. Can both accounts be accurate? What evidence could test them?",
				"Output could rise while shifts grew longer. Production logs could test the owner's claim and time records or other workers' accounts could test the claim about shifts.",
				"List what each person observed directly. What information is missing from each account?",
			),
		],
		[
			"Being a citizen",
			activity(
				"A city asks only drivers at a parking garage whether it should replace a bus stop with parking. Explain a weakness and design a fairer way to gather public input.",
				"The sample favors drivers and excludes many transit riders. Surveying residents across neighborhoods and travel modes at varied times would give more groups a voice.",
				"Name three groups affected by the change. Which would rarely visit the garage?",
			),
		],
		[
			"How American government began",
			activity(
				"At the Constitutional Convention, some delegates wanted representation by population and others wanted equal votes for each state. How did the structure of Congress combine the two ideas?",
				"House seats are apportioned by population. Each state has two senators. The two chambers give both approaches a role in making federal laws.",
				"Imagine a large state and a small state. Which plan would each prefer, and why might two chambers help?",
			),
		],
		[
			"What government is for",
			activity(
				"Two towns share a river. A factory upstream earns income for one town while pollution increases water treatment costs downstream. Why might the towns need a joint rule?",
				"Some costs fall on people outside the town receiving the income. A joint rule could reduce pollution or share costs. A strong answer considers both communities.",
				"Make a list of who benefits and who pays. Follow the direction of the water.",
			),
		],
		[
			"How the government works",
			activity(
				"The U.S. president vetoes a bill. A classmate says that ends the matter in every case. Evaluate the claim and explain what the process shows about power.",
				"Congress can override a veto with a two-thirds vote in each chamber. The veto and the override let each branch check the other.",
				"Draw the path of the bill back to Congress. What would both chambers need to do next?",
			),
		],
		[
			"The US and the world",
			activity(
				"The U.S. and a trading partner each depend on parts produced in the other country. A shipping delay affects one part. Explain how the delay could affect both countries and suggest one way to reduce the risk.",
				"A missing part can slow final assembly and reduce orders for suppliers in both countries. Holding spare inventory or finding additional suppliers can help, with added cost.",
				"Sketch the supply chain in both directions. Mark the missing part and trace which steps depend on it.",
			),
		],
	]),
}

export function practiceFor(grade: CompareGrade, score: CompareScore) {
	return score.topics
		.filter((t) => t.right < t.of)
		.sort((a, b) => b.of - b.right - (a.of - a.right))
		.flatMap(({ area }) => {
			const task = examples[grade].get(area)
			return task ? [{ area, ...task }] : []
		})
}
