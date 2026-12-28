package game

// Default holds the numbers picked by playing thousands of bot games (cmd/sim).
func Default(seats int) Rules {
	r := Rules{
		Meal: [5]int{0, 2, 4, 6, 8}, Pair: 3, Triple: 6, Goal: 24, Density: 35,
		Uses:    [6]int{2, 2, 2, 2, 2, 2},
		Gain:    [6]int{3, 3, 4, 1, 3, 3},
		Again:   [6]int{2, 3, 4, 0, 2, 2},
		CatchUp: true,
	}
	switch seats {
	case 2:
		// With one opponent, freezing helps less and a shield helps more.
		r.Gain[Marin], r.Again[Marin] = 6, 4
		r.Gain[Sylvan], r.Again[Sylvan] = 3, 3
		r.Gain[Zephyr], r.Again[Zephyr] = 2, 1
		r.Again[Sol] = 1
	case 3:
		r.Gain[Marin] = 4
		r.Again[Sylvan] = 3
		r.Again[Zephyr] = 1
		r.Again[Nyx] = 1
	case 4:
		r.Again[Zephyr] = 1
		r.Gain[Nyx] = 2
	}
	if seats >= 5 {
		// The first two open while the board tells the least.
		r.Start = [6]int{1, 1}
		// Shields and peeks only help their owner, so they fade in a crowd.
		r.Gain[Sylvan] = 5
		r.Again[Sol] = 3
	}
	return r
}
