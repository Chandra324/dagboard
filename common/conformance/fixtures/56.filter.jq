# ListFunctions lists every brick, so its response changes with every library edit:
# compare only the math examples, which change rarely
{items: (.items | with_entries(select(.key | test("^test\\.shared/examples/math\\."))))}
