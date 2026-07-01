# Uncertainty Calculator — examples

Paste these into a note with the plugin enabled.

## Resistor power, with an uncertainty budget

```calc
# P = I²R
I = 0.50 ± 0.01
R = 100 ± 2
P = I**2 * R
P | budget
```

`I` dominates the budget because it enters squared.

## g from a pendulum (Type A period + Type B length)

```calc
# T from five timed swings, L measured once
L = 1.000 ± 0.002
T = typeA(2.01, 2.00, 2.02, 1.99, 2.00)
g = 4 * pi**2 * L / T**2
g | expand 0.95
```

The Type A period carries finite degrees of freedom, so the coverage factor is k ≈ 2.5
(larger than the k = 2 you would assume for infinite dof).

## Where the linear method breaks down

```calc
# near a turning point of sin, the first-order approximation underestimates badly
theta = 1.5 ± 0.3
sin(theta)
sin(theta) | mc 100000
```

The linear result is ±0.021; the Monte Carlo standard deviation is ~0.064 and the output distribution is skewed.

## Inline

The period is `=2*pi*sqrt((1.000 ± 0.002)/(9.81 ± 0.02))` seconds, and a 5% tolerance on `=200 ± 5%` gives the ± shown.
