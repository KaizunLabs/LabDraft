import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class AlgorithmLab {
    static List<List<Integer>> subsets(int[] input) {
        int[] values = input.clone();
        Arrays.sort(values);
        List<List<Integer>> answer = new ArrayList<>();
        buildSubsets(values, 0, new ArrayList<>(), answer);
        return answer;
    }

    static void buildSubsets(
        int[] values, int start, List<Integer> path,
        List<List<Integer>> answer
    ) {
        answer.add(new ArrayList<>(path));
        for (int index = start; index < values.length; index++) {
            if (index > start && values[index] == values[index - 1]) {
                continue;
            }
            path.add(values[index]);
            buildSubsets(values, index + 1, path, answer);
            path.remove(path.size() - 1);
        }
    }

    static List<List<Integer>> permutations(int[] input) {
        int[] values = input.clone();
        Arrays.sort(values);
        List<List<Integer>> answer = new ArrayList<>();
        buildPermutations(
            values, new boolean[values.length], new ArrayList<>(), answer
        );
        return answer;
    }

    static void buildPermutations(
        int[] values, boolean[] used, List<Integer> path,
        List<List<Integer>> answer
    ) {
        if (path.size() == values.length) {
            answer.add(new ArrayList<>(path));
            return;
        }
        for (int index = 0; index < values.length; index++) {
            if (used[index]) continue;
            if (index > 0 && values[index] == values[index - 1]
                && !used[index - 1]) {
                continue;
            }
            used[index] = true;
            path.add(values[index]);
            buildPermutations(values, used, path, answer);
            path.remove(path.size() - 1);
            used[index] = false;
        }
    }

    static List<List<String>> solveNQueens(int size) {
        List<List<String>> answer = new ArrayList<>();
        if (size <= 0) return answer;
        int[] columns = new int[size];
        Arrays.fill(columns, -1);
        placeQueen(0, columns, answer);
        return answer;
    }

    static void placeQueen(
        int row, int[] columns, List<List<String>> answer
    ) {
        int size = columns.length;
        if (row == size) {
            List<String> board = new ArrayList<>();
            for (int currentRow = 0; currentRow < size; currentRow++) {
                char[] cells = new char[size];
                Arrays.fill(cells, '.');
                cells[columns[currentRow]] = 'Q';
                board.add(new String(cells));
            }
            answer.add(board);
            return;
        }
        for (int column = 0; column < size; column++) {
            if (!isSafe(row, column, columns)) continue;
            columns[row] = column;
            placeQueen(row + 1, columns, answer);
            columns[row] = -1;
        }
    }

    static boolean isSafe(int row, int column, int[] columns) {
        for (int previous = 0; previous < row; previous++) {
            if (columns[previous] == column
                || Math.abs(columns[previous] - column) == row - previous) {
                return false;
            }
        }
        return true;
    }

    public static void main(String[] args) {
        int[] ordinary = {1, 2, 3};
        List<List<Integer>> ordinarySubsets = subsets(ordinary);
        List<List<Integer>> ordinaryPermutations = permutations(ordinary);
        System.out.println(
            "Subsets [1, 2, 3] (count " + ordinarySubsets.size()
                + "): " + ordinarySubsets
        );
        System.out.println(
            "Permutations [1, 2, 3] (count " + ordinaryPermutations.size()
                + "): " + ordinaryPermutations
        );

        int[] repeated = {1, 1, 2};
        List<List<Integer>> repeatedSubsets = subsets(repeated);
        List<List<Integer>> repeatedPermutations = permutations(repeated);
        System.out.println(
            "Subsets [1, 1, 2] (count " + repeatedSubsets.size()
                + "): " + repeatedSubsets
        );
        System.out.println(
            "Permutations [1, 1, 2] (count " + repeatedPermutations.size()
                + "): " + repeatedPermutations
        );
        System.out.println(
            "Empty input subsets: " + subsets(new int[0]) + " (count 1)"
        );
        System.out.println(
            "Empty input permutations: " + permutations(new int[0])
                + " (count 1)"
        );

        for (int size = 1; size <= 4; size++) {
            List<List<String>> boards = solveNQueens(size);
            System.out.println(
                "N-Queens N=" + size + ": " + boards.size()
                    + " solution(s)"
            );
            if (size == 4) {
                for (int index = 0; index < boards.size(); index++) {
                    System.out.println("Solution " + (index + 1) + ":");
                    for (String line : boards.get(index)) {
                        System.out.println(line);
                    }
                }
            }
        }
    }
}
