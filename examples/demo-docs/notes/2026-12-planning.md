# Planning notes, December

Short notes from the planning session. Not a decision record, see [Decisions](../decisions.md) for those.

## Agenda

1. Where do we stand on R-004 (conflict review)?
2. Who runs the relay (AD-05)?
3. Release date for 1.5

## R-004: conflict review

The detection works. What is missing is the screen. Two layouts were discussed:

- A list of conflicts on the home screen, tap to open
- A banner that opens a full-screen review

The list won because it scales to many conflicts. We still need a design for the side-by-side view.

## AD-05: who runs the relay?

| Option                  | For                      | Against                  |
| ----------------------- | ------------------------ | ------------------------ |
| The project runs it     | Works out of the box     | Costs money, a target    |
| The user runs it        | No trust needed          | A hurdle for most people |
| Both, user can override | Easy default, no lock-in | More to build and test   |

Leaning towards the last one. To be written up as an accepted decision after the prototype.

## Actions

- [ ] Draw the side-by-side conflict view
- [ ] Prototype the relay with one hosted instance
- [x] Move the old design notes into [the architecture page](../architecture.md)
- [ ] Update the [setup guide](../guides/setup.md) for the new CLI flags

## Links

Related: [Requirements](../requirements.md), [Errors](../api/errors.md).
