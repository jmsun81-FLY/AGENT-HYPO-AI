"""SNAPS 11 - one-sample hypothesis test reference adaptation.
Based on Professor's hyp_test_tool2(1).py: math.sqrt and scipy.stats.
AI-assisted draft for student review. Original file is unchanged.
Run directly for interactive input, or import run_hypothesis_test for an agent.
"""
from math import sqrt, isfinite
import scipy.stats as stat


# Core calculations: the student's controlled statistical tool, not an LLM.
def run_hypothesis_test(samp_size, samp_mean, test_val, sd,
                        population_sd_known, test_type, variable_description,
                        variable_name=None):
    """test_type: 'left', 'right', or 'two'; alpha fixed at 0.05."""
    alpha = 0.05
    if isinstance(samp_size, bool) or not isinstance(samp_size, int) or samp_size < 2:
        raise ValueError('Sample size must be a whole number of at least 2.')
    if not all(isfinite(v) for v in (samp_mean, test_val, sd)) or sd <= 0:
        raise ValueError('Means must be finite and SD must be finite and positive.')
    if not isinstance(population_sd_known, bool):
        raise ValueError('population_sd_known must be True or False.')
    if test_type not in ('left', 'right', 'two'):
        raise ValueError('Choose left, right, or two.')
    if not isinstance(variable_description, str) or not variable_description.strip():
        raise ValueError('Provide a variable description.')
    variable_description = variable_description.strip()
    if variable_name is None:
        variable_name = variable_description  # Backward compatibility with v1.
    if not isinstance(variable_name, str) or not variable_name.strip():
        raise ValueError('Provide a variable name.')
    variable_name = variable_name.strip()

    # Original calculation, with no premature rounding.
    standard_error = sd / sqrt(samp_size)
    test_stat = (samp_mean - test_val) / standard_error
    if population_sd_known:
        test_name = 'Z-test'
        df = None
        distribution = stat.norm
    else:
        test_name = 'T-test'
        df = samp_size - 1  # Corrected from original code: df = n - 1.
        distribution = stat.t(df)

    p_left = float(distribution.cdf(test_stat))
    p_right = float(distribution.sf(test_stat))
    p_two = float(min(1.0, 2 * distribution.sf(abs(test_stat))))
    critical_values = {
        'left_0.025': float(distribution.ppf(0.025)),
        'left_0.05': float(distribution.ppf(0.05)),
        'right_0.025': float(distribution.isf(0.025)),
        'right_0.05': float(distribution.isf(0.05)),
    }

    # NEW: choose the p-value based on the hypothesis, not the sign of t or z.
    if test_type == 'right':
        null = f'mu <= {test_val:g}'
        alternative = f'mu > {test_val:g}'
        p_value = p_right
        selected_critical = [critical_values['right_0.05']]
        comparison = 'greater than'
    elif test_type == 'left':
        null = f'mu >= {test_val:g}'
        alternative = f'mu < {test_val:g}'
        p_value = p_left
        selected_critical = [critical_values['left_0.05']]
        comparison = 'less than'
    else:
        null = f'mu = {test_val:g}'
        alternative = f'mu != {test_val:g}'
        p_value = p_two
        selected_critical = [critical_values['left_0.025'], critical_values['right_0.025']]
        comparison = 'different from'

    # NEW: technical and practical outcomes are determined by Python.
    reject = p_value < alpha
    technical = 'Reject the null hypothesis.' if reject else 'Fail to reject the null hypothesis.'
    evidence = 'sufficient' if reject else 'insufficient'
    practical = (f'At the 5% significance level, there is {evidence} statistical '
                 f'evidence that the population mean for "{variable_name}" '
                 f'is {comparison} {test_val:g}.')

    # Return actual numbers and decisions for the agent's runtime handoff.
    return {
        'variable_name': variable_name, 'variable_description': variable_description,
        'standard_error': float(standard_error),
        'sample_size': samp_size, 'sample_mean': samp_mean,
        'hypothesized_mean': test_val, 'sd': sd,
        'population_sd_known': population_sd_known,
        'test_name': test_name, 'test_type': test_type, 'alpha': alpha,
        'null_hypothesis': null, 'alternative_hypothesis': alternative,
        'test_statistic': float(test_stat), 'degrees_of_freedom': df,
        'p_left': p_left, 'p_right': p_right, 'p_two_sided': p_two,
        'selected_p_value': p_value, 'critical_values': critical_values,
        'selected_critical_values': selected_critical,
        'reject_null': reject, 'technical_outcome': technical,
        'practical_outcome': practical,
    }


# Retain the original professor's interactive console workflow.
def ask_float(prompt, positive=False):
    while True:
        try:
            value = float(input(prompt))
            if isfinite(value) and (not positive or value > 0):
                return value
        except ValueError:
            pass
        print('Please enter a valid numeric value' + (' greater than zero.' if positive else '.'))


def ask_choice(prompt, options):
    while True:
        value = input(prompt).strip().upper()
        if value in options:
            return value
        print('Please choose one of: ' + ', '.join(options))


def main():
    while True:
        print('\nAGENT HYPO - ONE-SAMPLE HYPOTHESIS TEST\n')
        while True:
            samp_size = input('Please provide your sample size: ').strip()
            if samp_size.isdigit() and int(samp_size) >= 2:
                samp_size = int(samp_size)
                break
            print('Please enter a whole number of at least 2.')
        samp_mean = ask_float('Please provide your sample mean: ')
        test_val = ask_float('What is your hypothesized value or test mean? ')
        pop_sd_Q = ask_choice('Do you know the population SD? (Y/N): ', ('Y', 'N'))
        sd = ask_float('What is your population SD? ' if pop_sd_Q == 'Y' else 'What is your sample SD? ', True)
        while True:
            variable_name = input('Name your research variable: ').strip()
            if variable_name:
                break
            print('Please enter a variable name.')
        while True:
            description = input('Describe your research variable: ').strip()
            if description:
                break
            print('Please enter a variable description.')
        tails = ask_choice('One-tailed or two-tailed test? (1/2): ', ('1', '2'))
        if tails == '1':
            direction = ask_choice('Choose null hypothesis: 1 = mu <= test value, 2 = mu >= test value: ', ('1', '2'))
            test_type = 'right' if direction == '1' else 'left'
        else:
            test_type = 'two'
        result = run_hypothesis_test(samp_size, samp_mean, test_val, sd,
                                     pop_sd_Q == 'Y', test_type, description, variable_name)
        print('\nRESULTS (alpha = 0.05)')
        print('Test:', result['test_name'], '-', result['test_type'])
        print('H0:', result['null_hypothesis'])
        print('H1:', result['alternative_hypothesis'])
        print(f"Standard error: {result['standard_error']:.7f}")
        print(f"Test statistic: {result['test_statistic']:.7f}")
        print('Degrees of freedom:', result['degrees_of_freedom'] if result['degrees_of_freedom'] is not None else 'N/A')
        for key in ('p_left', 'p_right', 'p_two_sided', 'selected_p_value'):
            print(f'{key}: {result[key]:.7g}')
        print('Critical values:')
        for key, value in result['critical_values'].items():
            print(f'  {key}: {value:.5f}')
        print('Selected critical value(s):', ', '.join(f'{v:.5f}' for v in result['selected_critical_values']))
        print('Technical Outcome:', result['technical_outcome'])
        print('Practical Outcome:', result['practical_outcome'])
        if ask_choice('\nRun another test? (Y/N): ', ('Y', 'N')) == 'N':
            break


if __name__ == '__main__':
    main()
