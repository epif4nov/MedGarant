"""Teaching experiment only. Never feed patient or queue records into this function."""

import secrets


def illustration():
    modulus = 10007
    # Public, fixed, fictitious cohort with at most one vote per participant.
    cohort = [int(i % 5 != 0) for i in range(100)]
    left = right = positive = 0
    for bit in cohort:
        share = secrets.randbelow(modulus)
        left = (left + share) % modulus
        right = (right + bit - share) % modulus
        # Binary randomized response. P(truth)=3/4, likelihood ratio <=3.
        reported = bit if secrets.randbelow(4) < 3 else 1 - bit
        positive += reported
    return dict(
        n=len(cohort),
        joined=(left + right) % modulus,
        reported=positive,
        estimate=max(0, min(len(cohort), 2 * positive - len(cohort) // 2)),
    )
